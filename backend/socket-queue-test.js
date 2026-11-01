const { io } = require('socket.io-client');

const resourceId = '33333333-3333-3333-3333-333333333333';

async function loginDoctor() {
  const response = await fetch('http://localhost:3000/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: 'doctor@sehaty.test',
      password: 'securepass1234',
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Login failed: ${response.status} ${await response.text()}`,
    );
  }

  return response.json();
}

async function main() {
  const loginResult = await loginDoctor();

  const socket = io('http://localhost:3000', {
    transports: ['websocket'],
    auth: {
      token: loginResult.access_token,
    },
  });

  const timeout = setTimeout(() => {
    console.error('FAILED: queue snapshot was not received');
    socket.disconnect();
    process.exitCode = 1;
  }, 5000);

  socket.on('connect', () => {
    console.log('connected as doctor');

    socket.emit('join-queue', {
      resourceId,
    });
  });

  socket.on('queue-snapshot', (snapshot) => {
    clearTimeout(timeout);

    console.log('queue snapshot received:');
    console.log(JSON.stringify(snapshot, null, 2));

    socket.disconnect();
  });

  socket.on('exception', (error) => {
    clearTimeout(timeout);
    console.error('FAILED:', error);
    socket.disconnect();
    process.exitCode = 1;
  });

  socket.on('connect_error', (error) => {
    clearTimeout(timeout);
    console.error('Connection failed:', error.message);
    process.exitCode = 1;
  });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});