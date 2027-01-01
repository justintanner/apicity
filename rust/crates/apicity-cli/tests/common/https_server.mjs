// An HTTPS server with the certificate in the folder it is started in. It
// prints its port, and ends when whoever started it does.
import { readFileSync } from "node:fs";
import { createServer } from "node:https";

const PNG = Buffer.from("89504e470d0a1a0a", "hex");

const server = createServer(
  { key: readFileSync("server.key"), cert: readFileSync("server.pem") },
  (request, response) => {
    const isImage = request.url.startsWith("/media/");
    const link = `https://${request.headers.host}/media/a.png`;
    response.setHeader(
      "content-type",
      isImage ? "image/png" : "application/json"
    );
    response.end(
      isImage ? PNG : JSON.stringify({ path: request.url, url: link })
    );
  }
);
server.listen(0, "127.0.0.1", () => console.log(server.address().port));
process.stdin.on("end", () => process.exit(0)).resume();
