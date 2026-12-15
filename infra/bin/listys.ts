import { App } from 'aws-cdk-lib'

import { parseEnvironment } from '../lib/environments'
import { ReceiptPipelineStack } from '../lib/receipt-pipeline-stack'

const app = new App()
const environment = parseEnvironment(app.node.tryGetContext('env'))

new ReceiptPipelineStack(app, `listys-ocr-${environment}`, {
	environment,
	env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1' },
})
