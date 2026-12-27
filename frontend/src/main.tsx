import { createRoot } from "react-dom/client";
import "./base.css";
import App from "./App";
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator && location.protocol !== "file:")
  navigator.serviceWorker.register("/sw.js");
