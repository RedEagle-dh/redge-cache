import { getRouter } from "./router";
import { StartServer } from "@tanstack/react-start/server";

export default function render() {
  const router = getRouter();
  return <StartServer router={router} />;
}
