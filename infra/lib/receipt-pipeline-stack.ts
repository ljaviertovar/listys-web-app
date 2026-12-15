import path from 'node:path'
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib'
import * as iam from 'aws-cdk-lib/aws-iam'
import * as lambda from 'aws-cdk-lib/aws-lambda'
import { SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources'
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs'
import * as logs from 'aws-cdk-lib/aws-logs'
import * as s3 from 'aws-cdk-lib/aws-s3'
import * as scheduler from 'aws-cdk-lib/aws-scheduler'
import { LambdaInvoke } from 'aws-cdk-lib/aws-scheduler-targets'
import * as sqs from 'aws-cdk-lib/aws-sqs'
import type { Construct } from 'constructs'

import { OCR_TIMEOUTS } from '../../workers/ocr/src/config'
import { ENVIRONMENTS, VERCEL, type EnvironmentName } from './environments'
import { assertOcrConfig, OCR_CAPACITY, OCR_QUEUE, OCR_RECONCILE } from './ocr-settings'

const REPOSITORY_ROOT = path.join(__dirname, '../..')
const PHOTO_KEYS = 'tickets/*'
const DLQ_CONSUMER_TIMEOUT = Duration.seconds(30)
const RECONCILER_TIMEOUT = Duration.minutes(1)

interface ReceiptPipelineStackProps extends StackProps {
	environment: EnvironmentName
}

export class ReceiptPipelineStack extends Stack {
	constructor(scope: Construct, id: string, props: ReceiptPipelineStackProps) {
		super(scope, id, props)
		assertOcrConfig()
		const { environment } = props
		const settings = ENVIRONMENTS[environment]

		// Retained on stack deletion: the photos are user data.
		const bucket = new s3.Bucket(this, 'Receipts', {
			blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
			encryption: s3.BucketEncryption.S3_MANAGED,
			enforceSSL: true,
			removalPolicy: RemovalPolicy.RETAIN,
			cors: [{ allowedMethods: [s3.HttpMethods.POST], allowedOrigins: [...settings.appOrigins], allowedHeaders: ['*'] }],
			// No expiry by age: S3 cannot tell an abandoned upload from a receipt, so the reconciler removes those.
			lifecycleRules: [{ abortIncompleteMultipartUploadAfter: Duration.days(1) }],
		})

		const deadLetters = new sqs.Queue(this, 'ReadDeadLetters', {
			encryption: sqs.QueueEncryption.SQS_MANAGED,
			enforceSSL: true,
			retentionPeriod: Duration.days(14),
			visibilityTimeout: Duration.seconds(DLQ_CONSUMER_TIMEOUT.toSeconds() * 6),
		})

		const queue = new sqs.Queue(this, 'ReadRequests', {
			encryption: sqs.QueueEncryption.SQS_MANAGED,
			enforceSSL: true,
			visibilityTimeout: Duration.millis(OCR_QUEUE.visibilityTimeoutMs),
			deadLetterQueue: { queue: deadLetters, maxReceiveCount: OCR_QUEUE.maxReceiveCount },
		})

		const worker = this.handler('Worker', 'worker', environment, {
			timeout: Duration.millis(OCR_TIMEOUTS.workerMs),
			memorySize: 1024,
		})
		worker.addEventSource(new SqsEventSource(queue, {
			batchSize: OCR_CAPACITY.workerBatchSize,
			maxConcurrency: OCR_CAPACITY.workerMaxConcurrency,
		}))
		bucket.grantRead(worker, PHOTO_KEYS)

		const deadLetterConsumer = this.handler('DeadLetterConsumer', 'dlq-consumer', environment, {
			timeout: DLQ_CONSUMER_TIMEOUT,
			memorySize: 256,
		})
		deadLetterConsumer.addEventSource(new SqsEventSource(deadLetters, { batchSize: 1 }))

		const reconciler = this.handler('Reconciler', 'reconciler', environment, {
			timeout: RECONCILER_TIMEOUT,
			memorySize: 256,
		})
		queue.grantSendMessages(reconciler)
		reconciler.addEnvironment('QUEUE_URL', queue.queueUrl)
		new scheduler.Schedule(this, 'ReconcileSchedule', {
			schedule: scheduler.ScheduleExpression.rate(Duration.millis(OCR_RECONCILE.scheduleEveryMs)),
			target: new LambdaInvoke(reconciler),
		})

		const appRole = this.vercelRole(environment, bucket, queue)

		new CfnOutput(this, 'ReceiptsBucketName', { value: bucket.bucketName })
		new CfnOutput(this, 'ReadQueueUrl', { value: queue.queueUrl })
		new CfnOutput(this, 'AppRoleArn', { value: appRole.roleArn })
		new CfnOutput(this, 'Region', { value: this.region })
	}

	/** A Lambda with its log group and read access to this environment's secrets, which are created by hand. */
	private handler(
		id: string,
		file: string,
		environment: EnvironmentName,
		sizing: { timeout: Duration; memorySize: number },
	): NodejsFunction {
		const parameterPrefix = `/listys/${environment}/ocr`
		const fn = new NodejsFunction(this, id, {
			...sizing,
			entry: path.join(REPOSITORY_ROOT, 'workers/ocr/src/handlers', `${file}.ts`),
			projectRoot: REPOSITORY_ROOT,
			depsLockFilePath: path.join(REPOSITORY_ROOT, 'pnpm-lock.yaml'),
			runtime: lambda.Runtime.NODEJS_22_X,
			architecture: lambda.Architecture.ARM_64,
			environment: { PARAMETER_PREFIX: parameterPrefix },
			logGroup: new logs.LogGroup(this, `${id}Logs`, {
				retention: logs.RetentionDays.ONE_MONTH,
				removalPolicy: RemovalPolicy.DESTROY,
			}),
		})
		fn.addToRolePolicy(new iam.PolicyStatement({
			actions: ['ssm:GetParameter', 'ssm:GetParameters'],
			resources: [this.formatArn({ service: 'ssm', resource: 'parameter', resourceName: `${parameterPrefix.slice(1)}/*` })],
		}))
		return fn
	}

	/**
	 * The role the Next.js app assumes through Vercel's OIDC provider (registered by hand, once per account). Only this
	 * project, in the Vercel environment that matches this stack, can assume it.
	 */
	private vercelRole(environment: EnvironmentName, bucket: s3.IBucket, queue: sqs.IQueue): iam.Role {
		const issuer = `oidc.vercel.com/${VERCEL.team}`
		const providerArn = this.formatArn({ service: 'iam', region: '', resource: 'oidc-provider', resourceName: issuer })
		const role = new iam.Role(this, 'AppRole', {
			assumedBy: new iam.WebIdentityPrincipal(providerArn, {
				StringEquals: {
					[`${issuer}:aud`]: `https://vercel.com/${VERCEL.team}`,
					[`${issuer}:sub`]: `owner:${VERCEL.team}:project:${VERCEL.project}:environment:${ENVIRONMENTS[environment].vercelEnvironment}`,
				},
			}),
		})
		role.addToPolicy(new iam.PolicyStatement({
			actions: ['s3:PutObject', 's3:GetObject', 's3:DeleteObject'],
			resources: [bucket.arnForObjects(PHOTO_KEYS)],
		}))
		role.addToPolicy(new iam.PolicyStatement({
			actions: ['s3:ListBucket'],
			resources: [bucket.bucketArn],
			conditions: { StringLike: { 's3:prefix': PHOTO_KEYS } },
		}))
		role.addToPolicy(new iam.PolicyStatement({ actions: ['sqs:SendMessage'], resources: [queue.queueArn] }))
		return role
	}
}
