import React from 'react';
import { Routes, Route } from 'react-router-dom';
import ExecutionList from '../components/traces/ExecutionList';
import ExecutionDetail from '../components/traces/ExecutionDetail';

export default function ExecutionsPage() {
  return (
    <Routes>
      <Route index element={<ExecutionList />} />
      <Route path=":id" element={<ExecutionDetail />} />
    </Routes>
  );
}
