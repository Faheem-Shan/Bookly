import { Suspense } from "react";
import ConfirmEmailStatus from "./ConfirmEmailStatus";

// Opened from the link sent to a new email address (useSearchParams needs a Suspense boundary)
export default function ConfirmEmailPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmEmailStatus />
    </Suspense>
  );
}
