import { GlobalDialog } from "@/components/common/GlobalDialog";
import { InputHistoryGuard } from "./InputHistoryGuard";
import { NumberInputGuard } from "./NumberInputGuard";
import { EnterNavigation } from "./EnterNavigation";
import "../shared/styles/app.css";
import Router from "./routes";

function App() {
  return (
    <>
      <InputHistoryGuard />
      <NumberInputGuard />
      <EnterNavigation />
      <GlobalDialog />
      <Router />
    </>
  );
}

export default App;
