import ControlPlan from "@/components/ControlPlan";
import type { Msg } from "@/components/ui";

export default async function PlanAutres({ searchParams }: { searchParams: Msg }) {
  return <ControlPlan kind="autre" path="/plan/autres" m={await searchParams} />;
}
