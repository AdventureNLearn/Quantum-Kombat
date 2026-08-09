import { createFileRoute } from "@tanstack/react-router";
import { QuantumKombat } from "@/components/QuantumKombat";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return <QuantumKombat />;
}
