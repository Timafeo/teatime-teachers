import { ClassroomGate } from "../../../components/classroom-gate";
import { EalForm } from "./eal-form";

export default function EalAdjusterPage() {
  return <ClassroomGate toolId="eal-adjuster" title="EAL Adjuster" form={(props) => <EalForm {...props} />} />;
}
