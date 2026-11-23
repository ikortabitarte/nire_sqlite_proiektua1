import { useEffect, useState } from "react";
import SareaService from "../services/sarea-service";

export default function sareaInfoStatus() {
  const [connected, setConnected] = useState<boolean | null>(null);

  useEffect(() => {
    const loadStatus = async () => {
      const status = await SareaService.getCurrentStatus();
      setConnected(status.isConnected && status.isInternetReachable);
    };

    loadStatus();

    const unsubscribe = SareaService.subscribe((state) => {
      setConnected(state.isConnected && state.isInternetReachable);
    });

    return () => unsubscribe(); // cleanup
  }, []);

  return { connected };
}