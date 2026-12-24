import { Suspense } from "react";
import AdminProductForm from "./AdminProductForm";

// The form reads ?id= with useSearchParams, which needs a Suspense boundary
export default function AdminProductFormPage() {
  return (
    <Suspense fallback={null}>
      <AdminProductForm />
    </Suspense>
  );
}
