import { request } from 'node:https';

// Browser WebSockets cannot set Authorization. Relay the upgrade only to a
// Bailian ASR endpoint, without putting the key in a URL or forwarding cookies.
export const asrProxy = {
  name: 'bailian-asr-proxy',
  configureServer(server) {
    server.httpServer.on('upgrade', (req, client, head) => {
      if (!req.url.startsWith('/proxy/asr/')) return;
      const route = req.url.match(/^\/proxy\/asr\/(ws-[a-z0-9]+\.(?:cn-beijing|ap-southeast-1)\.maas\.aliyuncs\.com)\/(inference|realtime\?model=[\w.-]+)$/);
      const credential = req.headers['sec-websocket-protocol']?.match(/^asr,\s*auth\.([\w.-]+)$/)?.[1];
      if (!route || !credential || req.headers.origin !== 'http://' + req.headers.host) {
        client.end('HTTP/1.1 403 Forbidden\r\n\r\n');
        return;
      }
      const upstream = request({
        hostname: route[1],
        path: '/api-ws/v1/' + route[2],
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': req.headers['sec-websocket-key'],
          Authorization: 'Bearer ' + credential,
        },
      });
      client.on('error', () => client.destroy());
      client.on('close', () => upstream.destroy());
      upstream.on('error', () => client.destroy());
      upstream.on('response', (res) => {
        res.resume();
        client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
      });
      upstream.on('upgrade', (res, remote, initial) => {
        client.write([
          'HTTP/1.1 101 Switching Protocols',
          'Connection: Upgrade',
          'Upgrade: websocket',
          'Sec-WebSocket-Protocol: asr',
          'Sec-WebSocket-Accept: ' + res.headers['sec-websocket-accept'],
          '', '',
        ].join('\r\n'));
        remote.on('error', () => client.destroy());
        remote.on('close', () => client.destroy());
        client.on('close', () => remote.destroy());
        if (head.length) remote.write(head);
        if (initial.length) client.write(initial);
        client.pipe(remote).pipe(client);
      });
      upstream.end();
    });
  },
};
