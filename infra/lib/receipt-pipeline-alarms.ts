import { Duration } from 'aws-cdk-lib'
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch'
import * as cloudwatchActions from 'aws-cdk-lib/aws-cloudwatch-actions'
import type * as lambda from 'aws-cdk-lib/aws-lambda'
import * as sns from 'aws-cdk-lib/aws-sns'
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions'
import type * as sqs from 'aws-cdk-lib/aws-sqs'
import { Construct } from 'constructs'

import { OCR_BUDGET } from '../../src/lib/config/ocr-pipeline'
import { OCR_METRICS } from '../../workers/ocr/src/config'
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

		// Métricas propias del worker (EMF, ver workers/ocr/src/metrics.ts). Sin dimensiones: agregan todos los modelos.
		const own = (metricName: string, statistic: string, period = Duration.minutes(5)) =>
			new cloudwatch.Metric({ namespace: OCR_METRICS.namespace, metricName, statistic, period })

		// El disyuntor se abre cuando un modelo falla varias veces seguidas: el worker pasa al siguiente de la cadena,
		// pero conviene saberlo porque cada lectura sale más lenta o más cara.
		alarm('CircuitOpen', {
			alarmDescription: 'A model circuit opened: the worker is skipping that model and falling back to the next one.',
			metric: own('CircuitOpened', 'Sum'),
			threshold: 1,
			evaluationPeriods: 1,
			comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
		})

		// El reconciliador mide el gasto del mes cada 5 minutos; un periodo de 10 cubre dos mediciones.
		for (const share of OCR_BUDGET.alertThresholds) {
			const percent = Math.round(share * 100)
			alarm(`Budget${percent}Percent`, {
				alarmDescription: `The month's AI budget is ${percent}% spent or reserved.${share >= 1 ? ' New receipts wait until it renews.' : ''}`,
				metric: own('BudgetUsedPercent', 'Maximum', Duration.minutes(10)),
				threshold: percent,
				evaluationPeriods: 1,
				comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
			})
		}

		const results = { completed: own('ReceiptsCompleted', 'Sum'), review: own('ReceiptsNeedsReview', 'Sum'), failed: own('ReceiptsFailed', 'Sum') }
		const read = new cloudwatch.MathExpression({
			expression: 'completed + review + failed',
			usingMetrics: { completed: results.completed, review: results.review, failed: results.failed },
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
			new cloudwatch.GraphWidget({
				title: 'Receipts by result',
				stacked: true,
				left: [results.completed, results.review, results.failed, own('ReceiptsPaused', 'Sum'), own('ReceiptsRetried', 'Sum')],
			}),
			new cloudwatch.GraphWidget({
				title: 'Time to result, from queued (p50 / p95)',
				left: [own('TimeToResultMs', 'p50'), own('TimeToResultMs', 'p95')],
			}),
			new cloudwatch.GraphWidget({
				title: 'Needs-review and fallback rate (%)',
				left: [
					new cloudwatch.MathExpression({
						label: 'Needs review',
						expression: '100 * review / IF(read > 0, read, 1)',
						usingMetrics: { review: results.review, read },
					}),
					new cloudwatch.MathExpression({
						label: 'Pages that fell back',
						expression: '100 * fallback / IF(pages > 0, pages, 1)',
						usingMetrics: { fallback: own('PagesWithFallback', 'Sum'), pages: own('PagesRead', 'Sum') },
					}),
				],
			}),
			new cloudwatch.GraphWidget({
				title: 'Cost per receipt (USD, average) and model circuits opened',
				left: [own('ReceiptCostUsd', 'Average')],
				right: [own('CircuitOpened', 'Sum')],
			}),
			new cloudwatch.GraphWidget({
				title: 'Monthly AI budget used (%)',
				left: [own('BudgetUsedPercent', 'Maximum', Duration.minutes(10))],
				leftYAxis: { min: 0, max: 100 },
				leftAnnotations: OCR_BUDGET.alertThresholds.map(share => ({ value: Math.round(share * 100), label: `${Math.round(share * 100)}%` })),
			}),
			new cloudwatch.AlarmStatusWidget({ title: 'Alarms', alarms, width: 24 }),
		)
	}
}
