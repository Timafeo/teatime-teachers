import { ClassroomGate } from "../../../components/classroom-gate";
import { ContentForm } from "./content-form";

export default function ContentGeneratorPage() {
  return <ClassroomGate toolId="content-generator" title="Content Generator" form={(props) => <ContentForm {...props} />} />;
}
