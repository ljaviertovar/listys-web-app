import { App } from 'aws-cdk-lib'

import { parseEnvironment } from '../lib/environments'
import { ReceiptPipelineStack } from '../lib/receipt-pipeline-stack'

const app = new App()
const environment = parseEnvironment(app.node.tryGetContext('env'))

// Las variables de entorno solo se leen aquí, en la raíz de la app; el stack recibe el valor como propiedad.
const alertEmail = process.env.ALERT_EMAIL?.trim() || undefined

new ReceiptPipelineStack(app, `listys-ocr-${environment}`, {
	environment,
	alertEmail,
	env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1' },
})
