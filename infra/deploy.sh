#!/usr/bin/env bash
set -euo pipefail

STACK_NAME="spinning-wheel"
REGION="us-east-1"
PROFILE="workshop"
TEMPLATE_FILE="infra/template.yaml"

echo "Deploying CloudFormation stack: $STACK_NAME..."
aws cloudformation deploy \
  --template-file "$TEMPLATE_FILE" \
  --stack-name "$STACK_NAME" \
  --capabilities CAPABILITY_IAM \
  --profile "$PROFILE" \
  --region "$REGION"

echo "Stack deployment complete. Retrieving outputs..."

BUCKET_NAME=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" \
  --output text \
  --profile "$PROFILE" \
  --region "$REGION")

echo "Uploading static files to s3://$BUCKET_NAME..."
aws s3 sync . "s3://$BUCKET_NAME" \
  --exclude "*" \
  --include "index.html" \
  --delete \
  --profile "$PROFILE"

DISTRIBUTION_DOMAIN=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs[?OutputKey=='DistributionDomainName'].OutputValue" \
  --output text \
  --profile "$PROFILE" \
  --region "$REGION")

echo "Deployment successful."
echo "CloudFront domain: https://$DISTRIBUTION_DOMAIN"
