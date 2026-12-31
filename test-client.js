const WebSocket = require('ws');
const http = require('http');

const email = 'client_test_' + Date.now() + '@rael.local';
const password = 'securepassword123';

const postData = JSON.stringify({ email, password, acceptTos: true });

const req = http.request({
  hostname: '127.0.0.1',
  port: 3001,
  path: '/api/auth/register',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(postData)
  }
}, (res) => {
  let body = '';
  res.on('data', chunk => body += chunk);
  res.on('end', () => {
    const cookies = res.headers['set-cookie'];
    if (!cookies) {
      console.error('Erreur: Aucun cookie reçu');
      process.exit(1);
    }
    const tokenCookie = cookies.find(c => c.includes('rael_token='));
    const cookieValue = tokenCookie.split(';')[0];
    console.log('[TEST 1] Authentification réussie, cookie:', cookieValue);

    const wsUrl = 'ws://127.0.0.1:3001/ws?session=1&terminal=1';
    console.log(`[TEST 1] Connexion WebSocket vers ${wsUrl}...`);

    const ws = new WebSocket(wsUrl, {
      headers: {
        Cookie: cookieValue
      }
    });

    let receivedResponse = false;

    ws.on('open', () => {
      console.log('[TEST 1] WebSocket ouvert. Envoi de {type: "input_session", session: 1, data: "ls\\r"}...');
      ws.send(JSON.stringify({ type: 'input_session', session: 1, data: 'ls\r' }));
    });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'output' && msg.data) {
          process.stdout.write(msg.data);
          receivedResponse = true;
        } else if (msg.type === 'data' && msg.data) {
          process.stdout.write(msg.data);
          receivedResponse = true;
        } else {
          console.log('[MSG]', msg);
        }
      } catch {
        process.stdout.write(data.toString());
        receivedResponse = true;
      }
    });

    ws.on('error', (err) => {
      console.error('[TEST 1] Erreur WS:', err.message);
    });

    ws.on('close', (code, reason) => {
      console.log(`[TEST 1] Fermé code=${code} raison=${reason.toString()}`);
    });

    setTimeout(() => {
      console.log(`\n[TEST 1 RÉSULTAT] Réponse reçue du serveur: ${receivedResponse ? 'OUI (Panne côté navigateur)' : 'NON (Panne côté serveur)'}`);
      ws.close();
      process.exit(0);
    }, 3000);
  });
});

req.on('error', (err) => {
  console.error('[TEST 1] Erreur HTTP:', err.message);
  process.exit(1);
});

req.write(postData);
req.end();
