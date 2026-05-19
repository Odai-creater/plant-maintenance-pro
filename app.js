const express = require('express');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
  UpdateCommand,
  GetCommand,
} = require('@aws-sdk/lib-dynamodb');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json());

const SCHEDULES_TABLE = process.env.SCHEDULES_TABLE || 'PlantMaintenanceSchedules';
const HISTORY_TABLE = process.env.HISTORY_TABLE || 'PlantMaintenanceHistory';

const client = new DynamoDBClient({ region: process.env.AWS_REGION || 'ap-northeast-1' });
const docClient = DynamoDBDocumentClient.from(client);

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Plant Maintenance Pro is running on AWS Lambda',
    version: '2.0.0',
  });
});

// Register a maintenance schedule
app.post('/schedules', async (req, res) => {
  const { equipmentId, equipmentName, plantId, maintenanceType, scheduledAt, assignedTo } = req.body;

  if (!equipmentId || !equipmentName || !plantId || !scheduledAt) {
    return res.status(400).json({
      error: 'equipmentId, equipmentName, plantId, and scheduledAt are required',
    });
  }

  const schedule = {
    id: uuidv4(),
    equipmentId,
    equipmentName,
    plantId,
    maintenanceType: maintenanceType || 'routine',
    scheduledAt,
    assignedTo: assignedTo || 'unassigned',
    status: 'scheduled',
    isOverdue: new Date(scheduledAt) < new Date(),
    createdAt: new Date().toISOString(),
  };

  await docClient.send(new PutCommand({
    TableName: SCHEDULES_TABLE,
    Item: schedule,
  }));

  console.log(`[SCHEDULE] ${equipmentName} (${equipmentId}) at ${plantId} — scheduled: ${scheduledAt}`);
  res.json({ success: true, schedule });
});

// Get schedules (filter by plantId, status, or overdue)
app.get('/schedules', async (req, res) => {
  const { plantId, status, overdue } = req.query;

  const data = await docClient.send(new ScanCommand({ TableName: SCHEDULES_TABLE }));
  let results = data.Items || [];

  if (plantId) results = results.filter(s => s.plantId === plantId);
  if (status) results = results.filter(s => s.status === status);
  if (overdue === 'true') results = results.filter(s => s.isOverdue && s.status !== 'completed');

  res.json({ total: results.length, schedules: results });
});

// Complete a maintenance task
app.patch('/schedules/:id/complete', async (req, res) => {
  const id = req.params.id;
  const { notes, completedBy } = req.body;

  const existing = await docClient.send(new GetCommand({
    TableName: SCHEDULES_TABLE,
    Key: { id },
  }));

  if (!existing.Item) {
    return res.status(404).json({ error: `Schedule ID ${id} not found` });
  }

  const completedAt = new Date().toISOString();

  await docClient.send(new UpdateCommand({
    TableName: SCHEDULES_TABLE,
    Key: { id },
    UpdateExpression: 'SET #s = :s, completedAt = :ca, completedBy = :cb, notes = :n',
    ExpressionAttributeNames: { '#s': 'status' },
    ExpressionAttributeValues: {
      ':s': 'completed',
      ':ca': completedAt,
      ':cb': completedBy || 'unknown',
      ':n': notes || '',
    },
  }));

  const schedule = {
    ...existing.Item,
    status: 'completed',
    completedAt,
    completedBy: completedBy || 'unknown',
    notes: notes || '',
  };

  const record = {
    id: uuidv4(),
    scheduleId: schedule.id,
    equipmentId: schedule.equipmentId,
    equipmentName: schedule.equipmentName,
    plantId: schedule.plantId,
    maintenanceType: schedule.maintenanceType,
    completedAt,
    completedBy: schedule.completedBy,
    notes: schedule.notes,
  };

  await docClient.send(new PutCommand({
    TableName: HISTORY_TABLE,
    Item: record,
  }));

  console.log(`[COMPLETED] ${schedule.equipmentName} maintenance completed by ${schedule.completedBy}`);
  res.json({ success: true, schedule, record });
});

// Get maintenance history
app.get('/history', async (req, res) => {
  const { plantId, equipmentId } = req.query;

  const data = await docClient.send(new ScanCommand({ TableName: HISTORY_TABLE }));
  let results = data.Items || [];

  if (plantId) results = results.filter(r => r.plantId === plantId);
  if (equipmentId) results = results.filter(r => r.equipmentId === equipmentId);

  res.json({ total: results.length, history: results });
});

module.exports = app;
