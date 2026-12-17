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
import { ReceiptPipelineAlarms } from './receipt-pipeline-alarms'

const REPOSITORY_ROOT = path.join(__dirname, '../..')
const PHOTO_KEYS = 'tickets/*'
const DLQ_CONSUMER_TIMEOUT = Duration.seconds(30)
const RECONCILER_TIMEOUT = Duration.minutes(1)
const SCHEDULER_MAX_EVENT_AGE = Duration.minutes(1)

interface ReceiptPipelineStackProps extends StackProps {
	environment: EnvironmentName
	/** Correo que recibe las alertas; se pasa al desplegar para no escribirlo en el repositorio público. */
	alertEmail?: string
}

/**
 * Define con AWS CDK la infraestructura de lectura asíncrona de recibos por entorno:
 * fotos en S3, solicitudes en SQS, funciones Lambda y acceso de la app desde Vercel.
 * Este stack configura los recursos y sus permisos; la lógica OCR vive en los handlers.
 */
export class ReceiptPipelineStack extends Stack {
	/**
	 * Valida la configuración OCR y declara los recursos, sus conexiones y las salidas
	 * del despliegue. CDK convierte estas definiciones en una plantilla de CloudFormation.
	 */
	constructor(scope: Construct, id: string, props: ReceiptPipelineStackProps) {
		super(scope, id, props)
		assertOcrConfig()
		const { environment } = props
		const settings = ENVIRONMENTS[environment]

		// Conserva las fotos al eliminar el stack porque son datos del usuario.
		const bucket = new s3.Bucket(this, 'Receipts', {
			blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
			encryption: s3.BucketEncryption.S3_MANAGED,
			enforceSSL: true,
			removalPolicy: RemovalPolicy.RETAIN,
			cors: [{ allowedMethods: [s3.HttpMethods.POST], allowedOrigins: [...settings.appOrigins], allowedHeaders: ['*'] }],
			// No caducan las fotos por edad: S3 no distingue una carga abandonada de un recibo válido.
			// El reconciliador borra las fotos de los recibos con subida abandonada 7 días (OCR_UPLOAD.abandonAfterMs).
			lifecycleRules: [{ abortIncompleteMultipartUploadAfter: Duration.days(1) }],
		})

		// Aísla los mensajes que agotan sus intentos para poder tratar el fallo por separado.
		const deadLetters = new sqs.Queue(this, 'ReadDeadLetters', {
			encryption: sqs.QueueEncryption.SQS_MANAGED,
			enforceSSL: true,
			retentionPeriod: Duration.days(14),
			visibilityTimeout: Duration.seconds(DLQ_CONSUMER_TIMEOUT.toSeconds() * 6),
		})

		// Desacopla la subida de fotos del OCR y reintenta las solicitudes antes de enviarlas a la DLQ.
		const queue = new sqs.Queue(this, 'ReadRequests', {
			encryption: sqs.QueueEncryption.SQS_MANAGED,
			enforceSSL: true,
			visibilityTimeout: Duration.millis(OCR_QUEUE.visibilityTimeoutMs),
			deadLetterQueue: { queue: deadLetters, maxReceiveCount: OCR_QUEUE.maxReceiveCount },
		})

		// Procesa solicitudes de SQS con concurrencia limitada y acceso de lectura a las fotos.
		const worker = this.handler('Worker', 'worker', environment, {
			timeout: Duration.millis(OCR_TIMEOUTS.workerMs),
			memorySize: 1024,
		})
		worker.addEventSource(new SqsEventSource(queue, {
			batchSize: OCR_CAPACITY.workerBatchSize,
			maxConcurrency: OCR_CAPACITY.workerMaxConcurrency,
			// Permite al worker confirmar solo los mensajes que sí procesó cuando un lote falla en parte.
			reportBatchItemFailures: true,
		}))
		bucket.grantRead(worker, PHOTO_KEYS)
		// El worker lee las fotos por el nombre del bucket; no es un secreto.
		worker.addEnvironment('RECEIPTS_BUCKET', bucket.bucketName)

		// Conecta la DLQ a su consumidor; por ahora su handler falla para conservar los mensajes.
		const deadLetterConsumer = this.handler('DeadLetterConsumer', 'dlq-consumer', environment, {
			timeout: DLQ_CONSUMER_TIMEOUT,
			memorySize: 256,
		})
		deadLetterConsumer.addEventSource(new SqsEventSource(deadLetters, { batchSize: 1 }))

		// Prepara la revisión periódica y el reencolado de trabajos; el handler aún es un placeholder.
		const reconciler = this.handler('Reconciler', 'reconciler', environment, {
			timeout: RECONCILER_TIMEOUT,
			memorySize: 256,
		})
		queue.grantSendMessages(reconciler)
		// Solo borra fotos bajo tickets/; no necesita leerlas ni listarlas.
		bucket.grantDelete(reconciler, PHOTO_KEYS)
		reconciler.addEnvironment('RECEIPTS_BUCKET', bucket.bucketName)
		reconciler.addEnvironment('QUEUE_URL', queue.queueUrl)
		new scheduler.Schedule(this, 'ReconcileSchedule', {
			schedule: scheduler.ScheduleExpression.rate(Duration.millis(OCR_RECONCILE.scheduleEveryMs)),
			// Sin reintentos propios: la siguiente ejecución llega en 5 minutos y por defecto Scheduler
			// reintentaría hasta 185 veces durante 24 horas, acumulando ejecuciones del reconciliador.
			target: new LambdaInvoke(reconciler, { retryAttempts: 0, maxEventAge: SCHEDULER_MAX_EVENT_AGE }),
		})

		new ReceiptPipelineAlarms(this, 'Alarms', {
			queue,
			worker,
			deadLetterConsumer,
			reconciler,
			alertEmail: props.alertEmail,
		})

		const appRole = this.vercelRole(environment, bucket, queue)

		// Expone los identificadores que necesita la app para usar los recursos desplegados.
		new CfnOutput(this, 'ReceiptsBucketName', { value: bucket.bucketName })
		new CfnOutput(this, 'ReadQueueUrl', { value: queue.queueUrl })
		new CfnOutput(this, 'AppRoleArn', { value: appRole.roleArn })
		new CfnOutput(this, 'Region', { value: this.region })
	}

	/**
	 * Crea una Lambda desde el archivo indicado en workers/ocr/src/handlers, con el tiempo
	 * límite y la memoria recibidos. Centraliza el runtime, los logs y el prefijo de parámetros.
	 * Solo permite leer parámetros SSM del entorno; esos parámetros se crean manualmente.
	 * Devuelve la función para que el constructor conecte eventos y permisos específicos.
	 */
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
			// Traza cada invocación y sus llamadas a S3 y SSM para ver dónde se va el tiempo.
			tracing: lambda.Tracing.ACTIVE,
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
	 * Crea y devuelve el rol que la app Next.js asume mediante OIDC de Vercel, cuyo proveedor
	 * se registra manualmente una vez por cuenta. Restringe la confianza al equipo, proyecto
	 * y entorno configurados, sin necesitar credenciales AWS permanentes en la app.
	 * Permite subir, leer, borrar y listar fotos bajo tickets/, y enviar solicitudes a SQS.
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
