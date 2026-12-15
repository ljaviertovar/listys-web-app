import { Duration } from 'aws-cdk-lib'
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch'
import * as cloudwatchActions from 'aws-cdk-lib/aws-cloudwatch-actions'
import type * as lambda from 'aws-cdk-lib/aws-lambda'
import * as sns from 'aws-cdk-lib/aws-sns'
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions'
import type * as sqs from 'aws-cdk-lib/aws-sqs'
import { Construct } from 'constructs'

import { OCR_SLO } from './ocr-settings'

interface ReceiptPipelineAlarmsProps {
	queue: sqs.IQueue
	worker: lambda.IFunction
	deadLetterConsumer: lambda.IFunction
	reconciler: lambda.IFunction
	/** Dirección que recibe las alertas. Sin ella el tema se crea igual, pero nadie queda suscrito. */
	alertEmail?: string
}

/**
 * Avisos y panel de la lectura de recibos. Agrupa el tema SNS, las alarmas y el dashboard
 * para que el stack principal solo declare los recursos del pipeline.
 */
export class ReceiptPipelineAlarms extends Construct {
	constructor(scope: Construct, id: string, props: ReceiptPipelineAlarmsProps) {
		super(scope, id)
		const { queue, worker, deadLetterConsumer, reconciler, alertEmail } = props

		const topic = new sns.Topic(this, 'Alerts')
		// La suscripción queda "pendiente" hasta que la persona confirma el correo que envía AWS.
		if (alertEmail) topic.addSubscription(new subscriptions.EmailSubscription(alertEmail))
		const notify = new cloudwatchActions.SnsAction(topic)

		const alarms: cloudwatch.Alarm[] = []
		const alarm = (name: string, options: cloudwatch.AlarmProps) => {
			const created = new cloudwatch.Alarm(this, name, { treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING, ...options })
			created.addAlarmAction(notify)
			alarms.push(created)
			return created
		}

		// Cada mensaje que llega a la DLQ invoca a su consumidor: es un recibo que agotó sus intentos.
		// Se cuentan invocaciones y no mensajes visibles porque el consumidor vacía la DLQ en segundos.
		alarm('DeadLetterReceived', {
			alarmDescription: 'A receipt exhausted its automatic retries and reached the dead-letter queue.',
			metric: deadLetterConsumer.metricInvocations({ period: Duration.minutes(1) }),
			threshold: 1,
			evaluationPeriods: 1,
			comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
		})

		// SLO de la cola: ningún recibo debería esperar más que esto sin que un worker lo tome.
		alarm('QueueTooOld', {
			alarmDescription: 'The oldest receipt has waited in the queue longer than the SLO.',
			metric: queue.metricApproximateAgeOfOldestMessage({ period: Duration.minutes(1), statistic: 'Maximum' }),
			threshold: OCR_SLO.maxQueueAgeMs / 1000,
			evaluationPeriods: 2,
			comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
		})

		// Exige 2 de 3 periodos para no avisar por un error aislado que SQS ya reintenta.
		alarm('WorkerErrors', {
			alarmDescription: 'The OCR worker keeps failing.',
			metric: worker.metricErrors({ period: Duration.minutes(5) }),
			threshold: 1,
			evaluationPeriods: 3,
			datapointsToAlarm: 2,
			comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
		})

		// Con maxConcurrency bien ajustado no debería haber throttles: si aparecen, falta cuota en la cuenta.
		alarm('WorkerThrottles', {
			alarmDescription: 'Lambda is throttling the OCR worker; the account may be out of concurrency.',
			metric: worker.metricThrottles({ period: Duration.minutes(5) }),
			threshold: 1,
			evaluationPeriods: 1,
			comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
		})

		// Si el reconciliador falla, los recibos atascados dejan de recuperarse.
		alarm('ReconcilerErrors', {
			alarmDescription: 'The reconciler is failing, so stuck receipts are not being recovered.',
			metric: reconciler.metricErrors({ period: Duration.minutes(5) }),
			threshold: 1,
			evaluationPeriods: 3,
			datapointsToAlarm: 2,
			comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
		})

		const dashboard = new cloudwatch.Dashboard(this, 'Dashboard')
		dashboard.addWidgets(
			new cloudwatch.GraphWidget({
				title: 'Queue age and depth',
				left: [queue.metricApproximateAgeOfOldestMessage({ statistic: 'Maximum' })],
				right: [queue.metricApproximateNumberOfMessagesVisible()],
			}),
			new cloudwatch.GraphWidget({
				title: 'Worker invocations, errors and throttles',
				left: [worker.metricInvocations(), worker.metricErrors(), worker.metricThrottles()],
			}),
			new cloudwatch.GraphWidget({
				title: 'Worker duration (p95 / max)',
				left: [worker.metricDuration({ statistic: 'p95' }), worker.metricDuration({ statistic: 'Maximum' })],
			}),
			new cloudwatch.GraphWidget({
				title: 'Dead-letter consumer invocations',
				left: [deadLetterConsumer.metricInvocations()],
			}),
			new cloudwatch.AlarmStatusWidget({ title: 'Alarms', alarms, width: 24 }),
		)
	}
}
