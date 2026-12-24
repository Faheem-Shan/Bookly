import { Suspense } from "react";
import ResetPasswordForm from "./ResetPasswordForm";

// The form reads uid and token from the query string (useSearchParams needs a Suspense boundary)
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
