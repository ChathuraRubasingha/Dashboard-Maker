import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import AuthProvider from './components/AuthProvider'
import DashboardList from './pages/DashboardList'
import DashboardBuilder from './pages/DashboardBuilder'
import VisualizationList from './pages/VisualizationList'
import VisualizationDesigner from './pages/VisualizationDesigner'
import VisualizationViewer from './pages/VisualizationViewer'
import VisualizationEditor from './pages/VisualizationEditor'
import ReportList from './pages/ReportList'
import ReportDesigner from './pages/ReportDesigner'
import ExcelTemplates from './pages/ExcelTemplates'
import ExcelReportEditor from './pages/ExcelReportEditor'
import LetterTemplates from './pages/LetterTemplates'
import LetterBuilder from './pages/LetterBuilder'
import LetterGenerate from './pages/LetterGenerate'
import GeneratedLetters from './pages/GeneratedLetters'
import DatabaseManager from './pages/DatabaseManager'
import { QueryBuilder } from './components/QueryBuilder'

function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboards" replace />} />
          <Route path="dashboards" element={<DashboardList />} />
          <Route path="dashboards/:id" element={<DashboardBuilder />} />
          <Route path="dashboards/new" element={<DashboardBuilder />} />
          <Route path="visualizations" element={<VisualizationList />} />
          <Route path="visualizations/new" element={<VisualizationDesigner />} />
          <Route path="visualizations/:id" element={<VisualizationViewer />} />
          <Route path="visualizations/:id/edit" element={<VisualizationEditor />} />
          <Route path="reports" element={<ReportList />} />
          <Route path="reports/new" element={<ReportDesigner />} />
          <Route path="reports/:id" element={<ReportDesigner />} />
          <Route path="excel-templates" element={<ExcelTemplates />} />
          <Route path="excel-reports/new" element={<ExcelReportEditor />} />
          <Route path="excel-reports/:reportId" element={<ExcelReportEditor />} />
          <Route path="letters" element={<LetterTemplates />} />
          <Route path="letters/generated" element={<GeneratedLetters />} />
          <Route path="letters/:id" element={<LetterBuilder />} />
          <Route path="letters/:id/generate" element={<LetterGenerate />} />
          <Route path="query-builder" element={<QueryBuilder />} />
          <Route path="databases" element={<DatabaseManager />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}

export default App
