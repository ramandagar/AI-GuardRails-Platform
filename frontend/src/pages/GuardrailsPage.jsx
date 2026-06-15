import React from 'react';
import { Routes, Route } from 'react-router-dom';
import GuardrailList from '../components/guardrails/GuardrailList';
import GuardrailForm from '../components/guardrails/GuardrailForm';

export default function GuardrailsPage() {
  return (
    <Routes>
      <Route index element={<GuardrailList />} />
      <Route path="new" element={<GuardrailForm />} />
      <Route path=":id/edit" element={<GuardrailForm isEdit />} />
    </Routes>
  );
}
