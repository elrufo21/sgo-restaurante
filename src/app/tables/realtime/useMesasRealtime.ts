import { useEffect, useRef, useState } from "react";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { buildApiUrl } from "@/shared/config/api";
import { mesasClientId, type MesasEvent } from "./mesasEvents";

type Options = {
  enabled: boolean;
  onChange: (change: MesasEvent) => void;
  onSync: () => void;
  onDisconnect?: () => void;
};

export function useMesasRealtime({ enabled, onChange, onSync, onDisconnect }: Options) {
  const [connected, setConnected] = useState(false);
  const handlers = useRef({ onChange, onSync, onDisconnect });
  handlers.current = { onChange, onSync, onDisconnect };

  useEffect(() => {
    if (!enabled) { setConnected(false); return; }
    let disposed = false;
    let initialRetries = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const connection = new HubConnectionBuilder()
      .withUrl(buildApiUrl("/mesas-hub"), {
        accessTokenFactory: () => useAuthStore.getState().token ?? "",
        withCredentials: false,
      })
      .withAutomaticReconnect({ nextRetryDelayInMilliseconds: (context) => Math.min(30000, 1000 * 2 ** Math.min(context.previousRetryCount, 5)) })
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on("MesasActualizadas", (change: MesasEvent) => {
      if (!disposed && change?.origen !== mesasClientId) handlers.current.onChange(change ?? {});
    });
    connection.onreconnecting(() => {
      if (!disposed) { setConnected(false); handlers.current.onDisconnect?.(); }
    });
    connection.onreconnected(() => {
      if (!disposed) { setConnected(true); handlers.current.onSync(); }
    });
    connection.onclose(() => {
      if (!disposed) { setConnected(false); handlers.current.onDisconnect?.(); retryTimer = setTimeout(() => void start(), 5000); }
    });
    const start = async () => {
      try {
        await connection.start();
        if (disposed) { await connection.stop(); return; }
        initialRetries = 0;
        setConnected(true);
        handlers.current.onSync();
      } catch {
        if (!disposed) {
          setConnected(false);
          const delay = Math.min(30000, 1000 * 2 ** Math.min(initialRetries++, 5));
          retryTimer = setTimeout(() => void start(), delay + Math.random() * 500);
        }
      }
    };
    void start();
    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      void connection.stop();
    };
  }, [enabled]);

  return connected;
}
