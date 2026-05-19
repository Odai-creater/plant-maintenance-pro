# Plant Maintenance Pro (AWS Lambda)

A factory equipment preventive maintenance scheduling service running on AWS Lambda + API Gateway + DynamoDB.

## Architecture

- **Runtime**: AWS Lambda (Node.js 18.x)
- **API**: API Gateway (HTTP API)
- **Database**: Amazon DynamoDB (2 tables)
- **Region**: ap-northeast-1 (Tokyo)
- **Framework**: Serverless Framework

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Health check |
| POST | `/schedules` | Register a maintenance schedule |
| GET | `/schedules` | Get schedules (filter by plant, status, or overdue) |
| PATCH | `/schedules/:id/complete` | Mark a maintenance task as completed |
| GET | `/history` | Get maintenance history |

## DynamoDB Tables

- **PlantMaintenanceSchedules**: Stores maintenance schedule records (partition key: `id`)
- **PlantMaintenanceHistory**: Stores completed maintenance history (partition key: `id`)

## Request Examples

### Register a maintenance schedule
```bash
curl -X POST https://<api-id>.execute-api.ap-northeast-1.amazonaws.com/schedules \
  -H "Content-Type: application/json" \
  -d '{
    "equipmentId": "EQ-WELD-001",
    "equipmentName": "Welding Robot Arm #1",
    "plantId": "PLANT-TAKAOKA",
    "maintenanceType": "preventive",
    "scheduledAt": "2026-06-01T08:00:00Z",
    "assignedTo": "Tanaka Kenji"
  }'
```

### Get overdue maintenance at a plant
```bash
curl "https://<api-id>.execute-api.ap-northeast-1.amazonaws.com/schedules?plantId=PLANT-TAKAOKA&overdue=true"
```

### Complete a maintenance task
```bash
curl -X PATCH https://<api-id>.execute-api.ap-northeast-1.amazonaws.com/schedules/<schedule-id>/complete \
  -H "Content-Type: application/json" \
  -d '{
    "completedBy": "Tanaka Kenji",
    "notes": "Replaced worn bearing. All checks passed."
  }'
```

### Get maintenance history
```bash
curl "https://<api-id>.execute-api.ap-northeast-1.amazonaws.com/history?plantId=PLANT-TAKAOKA"
```

## Deployment

```bash
npm install
npx serverless deploy --region ap-northeast-1
```

## Local Development

```bash
npm install
npm start
```

## Project Structure

```
├── app.js            # Express application logic and DynamoDB integration
├── handler.js        # AWS Lambda entrypoint (serverless-http wrapper)
├── local.js          # Local development server
├── serverless.yml    # Serverless Framework configuration (Lambda + DynamoDB)
├── package.json      # Dependencies and scripts
└── README.md         # This file
```

## Migration from On-Premise

This service was migrated from an on-premise Express.js application with in-memory storage to AWS Lambda + DynamoDB. Key improvements:

- **Durability**: Maintenance records persisted in DynamoDB — never lost on restart
- **Pay-per-use**: Zero cost during off-shift and holiday periods
- **High availability**: 99.95% SLA across all plant locations
- **Unified visibility**: All plants share a single maintenance schedule view
- **Zero ops burden**: No per-plant server management required
