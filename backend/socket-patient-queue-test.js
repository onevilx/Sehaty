const { PrismaClient } = require('@prisma/client');
const { io } = require('socket.io-client');

const prisma = new PrismaClient();

const baseUrl = process.env.BASE_URL ?? 'http://localhost:3000';
const resourceId =
  process.env.RESOURCE_ID ?? '33333333-3333-3333-3333-333333333333';
const staffPassword = process.env.STAFF_PASSWORD ?? 'securepass1234';
const patientPassword = 'securepass1234';

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const text = await response.text();
  let body = null;

  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    throw new Error(
      `${options.method ?? 'GET'} ${path} failed: ${response.status} ${text}`,
    );
  }

  return body;
}

async function login(email) {
  return request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: staffPassword }),
  });
}

async function registerPatient() {
  return request('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `patient-queue-${Date.now()}@sehaty.test`,
      password: patientPassword,
      full_name: 'Patient Queue Socket Test',
    }),
  });
}

function authenticatedPost(path, token, body) {
  return request(path, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function waitForConnection(socket) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Patient socket connection timed out'));
    }, 5000);

    socket.once('connect', () => {
      clearTimeout(timeout);
      resolve();
    });

    socket.once('connect_error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
  });
}

function waitForQueueStatus(socket, bookingId, expectedStatus) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off('queue-status-updated', handleStatus);
      reject(new Error(`Timed out waiting for ${expectedStatus}`));
    }, 5000);

    function handleStatus(payload) {
      if (payload?.bookingId !== bookingId) {
        return;
      }

      if (payload.status !== expectedStatus) {
        clearTimeout(timeout);
        socket.off('queue-status-updated', handleStatus);
        reject(
          new Error(`Expected ${expectedStatus}, received ${payload.status}`),
        );
        return;
      }

      clearTimeout(timeout);
      socket.off('queue-status-updated', handleStatus);
      console.log(`${expectedStatus}:`, payload);
      resolve(payload);
    }

    socket.on('queue-status-updated', handleStatus);
  });
}

function waitForNotification(socket, bookingId, expectedType) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off('notification', handleNotification);
      reject(new Error(`Timed out waiting for ${expectedType}`));
    }, 5000);

    function handleNotification(notification) {
      if (notification?.type !== expectedType) {
        return;
      }

      if (notification?.payload?.bookingId !== bookingId) {
        return;
      }

      clearTimeout(timeout);
      socket.off('notification', handleNotification);

      console.log(`${expectedType} notification:`, notification.payload);
      resolve(notification);
    }

    socket.on('notification', handleNotification);
  });
}

async function main() {
  let patientId;
  let bookingId;
  let socket;
  let testPassed = false;
  let originalResourceUserId;
  let resourceAssignmentChanged = false;

  try {
    const resource = await prisma.resource.findUnique({
      where: { id: resourceId },
      select: { id: true, status: true, userId: true },
    });

    if (!resource) {
      throw new Error(
        `Resource ${resourceId} does not exist. Load the chat test data first.`,
      );
    }

    if (resource.status !== 'ONLINE') {
      throw new Error(`Resource ${resourceId} must be ONLINE`);
    }

    const [patient, receptionist, doctor] = await Promise.all([
      registerPatient(),
      login('receptionist@sehaty.test'),
      login('doctor@sehaty.test'),
    ]);

    patientId = patient.user.id;
    originalResourceUserId = resource.userId;

    if (resource.userId !== doctor.user.id) {
      await prisma.resource.update({
        where: { id: resourceId },
        data: { userId: doctor.user.id },
      });
      resourceAssignmentChanged = true;
    }

    const booking = await prisma.booking.create({
      data: {
        patientId,
        resourceId,
        type: 'consultation',
        status: 'IN_REVIEW',
      },
    });
    bookingId = booking.id;

    socket = io(baseUrl, {
      transports: ['websocket'],
      auth: {
        token: patient.access_token,
      },
    });

    await waitForConnection(socket);
    console.log('Patient socket connected');

    // The gateway verifies the JWT and joins the personal room asynchronously.
    await new Promise((resolve) => setTimeout(resolve, 300));

    const approvalNotification = waitForNotification(
      socket,
      bookingId,
      'booking.approved',
    );

    await authenticatedPost(
      `/reviews/${bookingId}/action`,
      receptionist.access_token,
      { action: 'approve' },
    );
    await approvalNotification;

    const waitingEvent = waitForQueueStatus(socket, bookingId, 'WAITING');
    const checkedInNotification = waitForNotification(
      socket,
      bookingId,
      'patient.checked_in',
    );
    const enqueueResult = await authenticatedPost(
      `/reviews/${bookingId}/queue`,
      receptionist.access_token,
    );
    await Promise.all([waitingEvent, checkedInNotification]);

    const entryId = enqueueResult.queueEntry.id;

    const calledEvent = waitForQueueStatus(socket, bookingId, 'CALLED');
    const calledNotification = waitForNotification(
      socket,
      bookingId,
      'patient.called',
    );
    await authenticatedPost(`/queue/${entryId}/call`, doctor.access_token);
    await Promise.all([calledEvent, calledNotification]);

    const startedEvent = waitForQueueStatus(socket, bookingId, 'IN_PROGRESS');
    const startedNotification = waitForNotification(
      socket,
      bookingId,
      'consultation.started',
    );
    await authenticatedPost(`/queue/${entryId}/start`, doctor.access_token);
    await Promise.all([startedEvent, startedNotification]);

    const completedEvent = waitForQueueStatus(socket, bookingId, 'DONE');
    const completedNotification = waitForNotification(
      socket,
      bookingId,
      'consultation.completed',
    );
    await authenticatedPost(`/queue/${entryId}/complete`, doctor.access_token);
    await Promise.all([completedEvent, completedNotification]);

    const recoveredStatus = await request(
      `/bookings/${bookingId}/queue-status`,
      {
        headers: {
          Authorization: `Bearer ${patient.access_token}`,
        },
      },
    );

    if (recoveredStatus.status !== 'DONE') {
      throw new Error(
        `HTTP recovery expected DONE, received ${recoveredStatus.status}`,
      );
    }

    const notifications = await request('/notifications', {
      headers: {
        Authorization: `Bearer ${patient.access_token}`,
      },
    });

    const expectedNotificationTypes = [
      'booking.approved',
      'patient.checked_in',
      'patient.called',
      'consultation.started',
      'consultation.completed',
    ];

    const bookingNotifications = notifications.filter(
      (notification) => notification.payload?.bookingId === bookingId,
    );

    for (const type of expectedNotificationTypes) {
      const notificationExists = bookingNotifications.some(
        (notification) => notification.type === type,
      );

      if (!notificationExists) {
        throw new Error(`Persisted notification ${type} was not found`);
      }
    }

    console.log('HTTP recovery:', recoveredStatus);
    console.log(
      'Persisted notifications:',
      bookingNotifications.map((notification) => notification.type),
    );
    console.log(
      'PASS: patient queue and notification lifecycle is working',
    );
    testPassed = true;
  } finally {
    socket?.disconnect();

    if (resourceAssignmentChanged) {
      await prisma.resource.update({
        where: { id: resourceId },
        data: { userId: originalResourceUserId },
      });
    }

    if (testPassed && bookingId) {
      await prisma.booking.delete({ where: { id: bookingId } });
    }

    if (testPassed && patientId) {
      await prisma.user.delete({ where: { id: patientId } });
    }

    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('FAILED:', error.message);
  process.exitCode = 1;
});
