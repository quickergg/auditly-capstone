import { Navigate, useParams } from 'react-router-dom';

export default function FacultyAnswerKey() {
  const { id } = useParams();
  return <Navigate to={`/faculty/exams/${id}/questionnaire`} replace />;
}
