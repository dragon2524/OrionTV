import TCPHttpServer from "./tcpHttpServer";
import Logger from '@/utils/Logger';

const logger = Logger.withTag('RemoteControl');

// 访问令牌：随服务启动重新生成，手机必须通过带 token 的地址访问，
// 避免同一局域网内任意设备直接向电视注入文本。
const generateAccessToken = (): string => {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
};

const parseRequestUrl = (rawUrl: string): { path: string; token: string | null } => {
  const queryIndex = rawUrl.indexOf("?");
  const path = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
  const query = queryIndex === -1 ? "" : rawUrl.slice(queryIndex + 1);

  let token: string | null = null;
  query.split("&").forEach((pair) => {
    const [key, value] = pair.split("=");
    if (key === "token" && value) {
      try {
        token = decodeURIComponent(value);
      } catch {
        token = value;
      }
    }
  });

  return { path, token };
};

const getRemotePageHTML = (token: string) => {
  return `
  <!DOCTYPE html>
  <html>
  <head>
    <title>OrionTV Remote</title>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; background-color: #121212; color: white; }
      h3 { color: #eee; }
      #container { display: flex; flex-direction: column; align-items: center; width: 90%; max-width: 400px; }
      #text { width: 100%; padding: 15px; font-size: 16px; border-radius: 8px; border: 1px solid #333; background-color: #2a2a2a; color: white; margin-bottom: 20px; box-sizing: border-box; }
      button { width: 100%; padding: 15px; font-size: 18px; font-weight: bold; border: none; border-radius: 8px; background-color: #007AFF; color: white; cursor: pointer; }
      button:active { background-color: #0056b3; }
    </style>
  </head>
  <body>
    <div id="container">
      <h3>向电视发送文本</h3>
      <input id="text" placeholder="请输入..." />
      <button onclick="send()">发送</button>
    </div>
    <script>
      const ACCESS_TOKEN = ${JSON.stringify(token)};
      const withToken = (path) => path + '?token=' + encodeURIComponent(ACCESS_TOKEN);
      window.addEventListener('DOMContentLoaded', () => {
        fetch(withToken('/handshake'), { method: 'POST' }).catch(err => console.error('Handshake failed:', err));
      });
      function send() {
        const input = document.getElementById("text");
        const value = input.value;
        if (value) {
          fetch(withToken("/message"), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: value })
          })
          .catch(err => console.error('Message send failed:', err));
          input.value = '';
        }
      }
    </script>
  </body>
  </html>
  `;
};

class RemoteControlService {
  private httpServer: TCPHttpServer;
  private onMessage: (message: string) => void = () => {};
  private onHandshake: () => void = () => {};
  private accessToken: string = "";

  constructor() {
    this.httpServer = new TCPHttpServer();
    this.setupRequestHandler();
  }

  private getUnauthorizedResponse() {
    return {
      statusCode: 401,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Unauthorized" }),
    };
  }

  private setupRequestHandler() {
    this.httpServer.setRequestHandler((request) => {
      const { path, token } = parseRequestUrl(request.url);
      logger.debug("[RemoteControl] Received request:", request.method, path);

      try {
        if (token !== this.accessToken) {
          logger.info("[RemoteControl] Rejected request with invalid access token");
          return this.getUnauthorizedResponse();
        }

        if (request.method === "GET" && path === "/") {
          return {
            statusCode: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" },
            body: getRemotePageHTML(this.accessToken),
          };
        } else if (request.method === "POST" && path === "/message") {
          try {
            const parsedBody = JSON.parse(request.body || "{}");
            const message = parsedBody.message;
            if (message) {
              this.onMessage(message);
            }
            return {
              statusCode: 200,
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: "ok" }),
            };
          } catch (parseError) {
            logger.info("[RemoteControl] Failed to parse message body:", parseError);
            return {
              statusCode: 400,
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ error: "Invalid JSON" }),
            };
          }
        } else if (request.method === "POST" && path === "/handshake") {
          this.onHandshake();
          return {
            statusCode: 200,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "ok" }),
          };
        } else {
          return {
            statusCode: 404,
            headers: { "Content-Type": "text/plain" },
            body: "Not Found",
          };
        }
      } catch (error) {
        logger.info("[RemoteControl] Request handler error:", error);
        return {
          statusCode: 500,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ error: "Internal Server Error" }),
        };
      }
    });
  }

  public init(actions: { onMessage: (message: string) => void; onHandshake: () => void }) {
    this.onMessage = actions.onMessage;
    this.onHandshake = actions.onHandshake;
  }

  public async startServer(): Promise<string> {
    logger.debug("[RemoteControl] Attempting to start server...");

    try {
      // 每次启动/重启都刷新令牌，旧链接自动失效
      this.accessToken = generateAccessToken();
      const baseUrl = await this.httpServer.start();
      const url = `${baseUrl}/?token=${this.accessToken}`;
      logger.debug(`[RemoteControl] Server started successfully at: ${baseUrl}`);
      return url;
    } catch (error) {
      logger.info("[RemoteControl] Failed to start server:", error);
      throw new Error(error instanceof Error ? error.message : "Failed to start server");
    }
  }

  public stopServer() {
    logger.debug("[RemoteControl] Stopping server...");
    this.httpServer.stop();
    this.accessToken = "";
  }

  public getAccessToken(): string {
    return this.accessToken;
  }

  public isRunning(): boolean {
    return this.httpServer.getIsRunning();
  }
}

export const remoteControlService = new RemoteControlService();
