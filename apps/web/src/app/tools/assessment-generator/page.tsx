import { ClassroomGate } from "../../../components/classroom-gate";
import { AssessmentForm } from "./assessment-form";

export default function AssessmentGeneratorPage() {
  return <ClassroomGate toolId="assessment-generator" title="Assessment Generator" form={(props) => <AssessmentForm {...props} />} />;
}
