// vite.config.js
import { defineConfig } from "file:///home/claude/atelier/frontend/node_modules/vite/dist/node/index.js";
import react from "file:///home/claude/atelier/frontend/node_modules/@vitejs/plugin-react/dist/index.js";
import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";
var __vite_injected_original_dirname = "/home/claude/atelier/frontend";
var racine = path.resolve(__vite_injected_original_dirname, "..");
var config = {};
try {
  for (const ligne of fs.readFileSync(path.join(racine, ".atelier.env"), "utf8").split("\n")) {
    const m = ligne.match(/^([A-Z_]+)=(.*)$/);
    if (m) config[m[1]] = m[2].trim();
  }
} catch {
  console.warn(".atelier.env absent : lance d'abord scripts/test-emulateur.sh");
}
var port = process.env.EMULATOR_PORT || "9297";
var caPath = process.env.AWS_CA_BUNDLE || path.join(os.homedir(), ".aws/emulator", port, "ca.pem");
var agent = fs.existsSync(caPath) ? new https.Agent({ ca: fs.readFileSync(caPath) }) : void 0;
var directCible = (config.ATELIER_DIRECT_URL || "wss://127.0.0.1:1/direct").replace(/\/direct$/, "");
var relais = (cible, prefixe) => ({
  target: cible,
  changeOrigin: true,
  secure: true,
  agent,
  rewrite: (p) => p.replace(new RegExp("^" + prefixe), "") || "/"
});
var vite_config_default = defineConfig({
  plugins: [react()],
  define: { __COGNITO_CLIENT_ID__: JSON.stringify(config.COGNITO_CLIENT_ID || "") },
  server: {
    port: 5173,
    proxy: {
      "/api": relais(config.ATELIER_API_URL || "https://127.0.0.1:1", "/api"),
      "/cognito": relais(`https://127.0.0.1:${port}`, "/cognito"),
      // suivi en direct : l'étape de l'API WebSocket s'appelle « direct », le chemin reste le même
      // L'émulateur refuse une connexion WebSocket dont l'en-tête Origin n'est pas le sien
      // (protection locale, AWS ne le fait pas) : le relais présente donc l'origine de l'émulateur.
      "/direct": {
        target: directCible,
        ws: true,
        changeOrigin: true,
        secure: true,
        agent,
        configure: (proxy) => proxy.on("proxyReqWs", (req) => req.setHeader("origin", directCible.replace(/^wss/, "https")))
      }
    }
  }
});
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcuanMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImNvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9kaXJuYW1lID0gXCIvaG9tZS9jbGF1ZGUvYXRlbGllci9mcm9udGVuZFwiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9maWxlbmFtZSA9IFwiL2hvbWUvY2xhdWRlL2F0ZWxpZXIvZnJvbnRlbmQvdml0ZS5jb25maWcuanNcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfaW1wb3J0X21ldGFfdXJsID0gXCJmaWxlOi8vL2hvbWUvY2xhdWRlL2F0ZWxpZXIvZnJvbnRlbmQvdml0ZS5jb25maWcuanNcIjsvLyBMZSBuYXZpZ2F0ZXVyIG5lIHBhcmxlIHF1J1x1MDBFMCBWaXRlLiBWaXRlIHJlbGFpZSB2ZXJzIGwnXHUwMEU5bXVsYXRldXIsIGRvbnQgaWwgY29ubmFcdTAwRUV0IGxlIGNlcnRpZmljYXQgOlxuLy8gICAvYXBpICAgICAtPiBBUEkgR2F0ZXdheSBcdTAwRTltdWxcdTAwRTllIChhZHJlc3NlIFx1MDBFOWNyaXRlIHBhciBzY3JpcHRzL3Rlc3QtZW11bGF0ZXVyLnNoIGRhbnMgLmF0ZWxpZXIuZW52KVxuLy8gICAvY29nbml0byAtPiBwb2ludCBkJ2VudHJcdTAwRTllIENvZ25pdG8gZGUgbCdcdTAwRTltdWxhdGV1ciAoY29ubmV4aW9uIGRlcyBsdXRpbnMpXG5pbXBvcnQgeyBkZWZpbmVDb25maWcgfSBmcm9tICd2aXRlJ1xuaW1wb3J0IHJlYWN0IGZyb20gJ0B2aXRlanMvcGx1Z2luLXJlYWN0J1xuaW1wb3J0IGZzIGZyb20gJ25vZGU6ZnMnXG5pbXBvcnQgaHR0cHMgZnJvbSAnbm9kZTpodHRwcydcbmltcG9ydCBvcyBmcm9tICdub2RlOm9zJ1xuaW1wb3J0IHBhdGggZnJvbSAnbm9kZTpwYXRoJ1xuXG5jb25zdCByYWNpbmUgPSBwYXRoLnJlc29sdmUoX19kaXJuYW1lLCAnLi4nKVxuY29uc3QgY29uZmlnID0ge31cbnRyeSB7XG4gIGZvciAoY29uc3QgbGlnbmUgb2YgZnMucmVhZEZpbGVTeW5jKHBhdGguam9pbihyYWNpbmUsICcuYXRlbGllci5lbnYnKSwgJ3V0ZjgnKS5zcGxpdCgnXFxuJykpIHtcbiAgICBjb25zdCBtID0gbGlnbmUubWF0Y2goL14oW0EtWl9dKyk9KC4qKSQvKVxuICAgIGlmIChtKSBjb25maWdbbVsxXV0gPSBtWzJdLnRyaW0oKVxuICB9XG59IGNhdGNoIHsgY29uc29sZS53YXJuKCcuYXRlbGllci5lbnYgYWJzZW50IDogbGFuY2UgZFxcJ2Fib3JkIHNjcmlwdHMvdGVzdC1lbXVsYXRldXIuc2gnKSB9XG5cbmNvbnN0IHBvcnQgPSBwcm9jZXNzLmVudi5FTVVMQVRPUl9QT1JUIHx8ICc5Mjk3J1xuY29uc3QgY2FQYXRoID0gcHJvY2Vzcy5lbnYuQVdTX0NBX0JVTkRMRSB8fCBwYXRoLmpvaW4ob3MuaG9tZWRpcigpLCAnLmF3cy9lbXVsYXRvcicsIHBvcnQsICdjYS5wZW0nKVxuY29uc3QgYWdlbnQgPSBmcy5leGlzdHNTeW5jKGNhUGF0aCkgPyBuZXcgaHR0cHMuQWdlbnQoeyBjYTogZnMucmVhZEZpbGVTeW5jKGNhUGF0aCkgfSkgOiB1bmRlZmluZWRcbmNvbnN0IGRpcmVjdENpYmxlID0gKGNvbmZpZy5BVEVMSUVSX0RJUkVDVF9VUkwgfHwgJ3dzczovLzEyNy4wLjAuMToxL2RpcmVjdCcpLnJlcGxhY2UoL1xcL2RpcmVjdCQvLCAnJylcbmNvbnN0IHJlbGFpcyA9IChjaWJsZSwgcHJlZml4ZSkgPT4gKHtcbiAgdGFyZ2V0OiBjaWJsZSwgY2hhbmdlT3JpZ2luOiB0cnVlLCBzZWN1cmU6IHRydWUsIGFnZW50LFxuICByZXdyaXRlOiAocCkgPT4gcC5yZXBsYWNlKG5ldyBSZWdFeHAoJ14nICsgcHJlZml4ZSksICcnKSB8fCAnLycsXG59KVxuXG5leHBvcnQgZGVmYXVsdCBkZWZpbmVDb25maWcoe1xuICBwbHVnaW5zOiBbcmVhY3QoKV0sXG4gIGRlZmluZTogeyBfX0NPR05JVE9fQ0xJRU5UX0lEX186IEpTT04uc3RyaW5naWZ5KGNvbmZpZy5DT0dOSVRPX0NMSUVOVF9JRCB8fCAnJykgfSxcbiAgc2VydmVyOiB7XG4gICAgcG9ydDogNTE3MyxcbiAgICBwcm94eToge1xuICAgICAgJy9hcGknOiByZWxhaXMoY29uZmlnLkFURUxJRVJfQVBJX1VSTCB8fCAnaHR0cHM6Ly8xMjcuMC4wLjE6MScsICcvYXBpJyksXG4gICAgICAnL2NvZ25pdG8nOiByZWxhaXMoYGh0dHBzOi8vMTI3LjAuMC4xOiR7cG9ydH1gLCAnL2NvZ25pdG8nKSxcbiAgICAgIC8vIHN1aXZpIGVuIGRpcmVjdCA6IGwnXHUwMEU5dGFwZSBkZSBsJ0FQSSBXZWJTb2NrZXQgcydhcHBlbGxlIFx1MDBBQiBkaXJlY3QgXHUwMEJCLCBsZSBjaGVtaW4gcmVzdGUgbGUgbVx1MDBFQW1lXG4gICAgICAvLyBMJ1x1MDBFOW11bGF0ZXVyIHJlZnVzZSB1bmUgY29ubmV4aW9uIFdlYlNvY2tldCBkb250IGwnZW4tdFx1MDBFQXRlIE9yaWdpbiBuJ2VzdCBwYXMgbGUgc2llblxuICAgICAgLy8gKHByb3RlY3Rpb24gbG9jYWxlLCBBV1MgbmUgbGUgZmFpdCBwYXMpIDogbGUgcmVsYWlzIHByXHUwMEU5c2VudGUgZG9uYyBsJ29yaWdpbmUgZGUgbCdcdTAwRTltdWxhdGV1ci5cbiAgICAgICcvZGlyZWN0Jzoge1xuICAgICAgICB0YXJnZXQ6IGRpcmVjdENpYmxlLCB3czogdHJ1ZSwgY2hhbmdlT3JpZ2luOiB0cnVlLCBzZWN1cmU6IHRydWUsIGFnZW50LFxuICAgICAgICBjb25maWd1cmU6IChwcm94eSkgPT4gcHJveHkub24oJ3Byb3h5UmVxV3MnLCAocmVxKSA9PiByZXEuc2V0SGVhZGVyKCdvcmlnaW4nLCBkaXJlY3RDaWJsZS5yZXBsYWNlKC9ed3NzLywgJ2h0dHBzJykpKSxcbiAgICAgIH0sXG4gICAgfSxcbiAgfSxcbn0pXG4iXSwKICAibWFwcGluZ3MiOiAiO0FBR0EsU0FBUyxvQkFBb0I7QUFDN0IsT0FBTyxXQUFXO0FBQ2xCLE9BQU8sUUFBUTtBQUNmLE9BQU8sV0FBVztBQUNsQixPQUFPLFFBQVE7QUFDZixPQUFPLFVBQVU7QUFSakIsSUFBTSxtQ0FBbUM7QUFVekMsSUFBTSxTQUFTLEtBQUssUUFBUSxrQ0FBVyxJQUFJO0FBQzNDLElBQU0sU0FBUyxDQUFDO0FBQ2hCLElBQUk7QUFDRixhQUFXLFNBQVMsR0FBRyxhQUFhLEtBQUssS0FBSyxRQUFRLGNBQWMsR0FBRyxNQUFNLEVBQUUsTUFBTSxJQUFJLEdBQUc7QUFDMUYsVUFBTSxJQUFJLE1BQU0sTUFBTSxrQkFBa0I7QUFDeEMsUUFBSSxFQUFHLFFBQU8sRUFBRSxDQUFDLENBQUMsSUFBSSxFQUFFLENBQUMsRUFBRSxLQUFLO0FBQUEsRUFDbEM7QUFDRixRQUFRO0FBQUUsVUFBUSxLQUFLLCtEQUFnRTtBQUFFO0FBRXpGLElBQU0sT0FBTyxRQUFRLElBQUksaUJBQWlCO0FBQzFDLElBQU0sU0FBUyxRQUFRLElBQUksaUJBQWlCLEtBQUssS0FBSyxHQUFHLFFBQVEsR0FBRyxpQkFBaUIsTUFBTSxRQUFRO0FBQ25HLElBQU0sUUFBUSxHQUFHLFdBQVcsTUFBTSxJQUFJLElBQUksTUFBTSxNQUFNLEVBQUUsSUFBSSxHQUFHLGFBQWEsTUFBTSxFQUFFLENBQUMsSUFBSTtBQUN6RixJQUFNLGVBQWUsT0FBTyxzQkFBc0IsNEJBQTRCLFFBQVEsYUFBYSxFQUFFO0FBQ3JHLElBQU0sU0FBUyxDQUFDLE9BQU8sYUFBYTtBQUFBLEVBQ2xDLFFBQVE7QUFBQSxFQUFPLGNBQWM7QUFBQSxFQUFNLFFBQVE7QUFBQSxFQUFNO0FBQUEsRUFDakQsU0FBUyxDQUFDLE1BQU0sRUFBRSxRQUFRLElBQUksT0FBTyxNQUFNLE9BQU8sR0FBRyxFQUFFLEtBQUs7QUFDOUQ7QUFFQSxJQUFPLHNCQUFRLGFBQWE7QUFBQSxFQUMxQixTQUFTLENBQUMsTUFBTSxDQUFDO0FBQUEsRUFDakIsUUFBUSxFQUFFLHVCQUF1QixLQUFLLFVBQVUsT0FBTyxxQkFBcUIsRUFBRSxFQUFFO0FBQUEsRUFDaEYsUUFBUTtBQUFBLElBQ04sTUFBTTtBQUFBLElBQ04sT0FBTztBQUFBLE1BQ0wsUUFBUSxPQUFPLE9BQU8sbUJBQW1CLHVCQUF1QixNQUFNO0FBQUEsTUFDdEUsWUFBWSxPQUFPLHFCQUFxQixJQUFJLElBQUksVUFBVTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BSTFELFdBQVc7QUFBQSxRQUNULFFBQVE7QUFBQSxRQUFhLElBQUk7QUFBQSxRQUFNLGNBQWM7QUFBQSxRQUFNLFFBQVE7QUFBQSxRQUFNO0FBQUEsUUFDakUsV0FBVyxDQUFDLFVBQVUsTUFBTSxHQUFHLGNBQWMsQ0FBQyxRQUFRLElBQUksVUFBVSxVQUFVLFlBQVksUUFBUSxRQUFRLE9BQU8sQ0FBQyxDQUFDO0FBQUEsTUFDckg7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUNGLENBQUM7IiwKICAibmFtZXMiOiBbXQp9Cg==
