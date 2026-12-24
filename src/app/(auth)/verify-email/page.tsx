import { Suspense } from "react";
import VerifyEmailStatus from "./VerifyEmailStatus";

// The status reads uid and token from the query string (useSearchParams needs a Suspense boundary)
export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailStatus />
    </Suspense>
  );
}
