import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const PAGE_TITLES = {
  '/': 'Executive Operations Dashboard',
  '/orders': 'Production Order Management',
  '/machines': 'Machine Fleet Management',
  '/predictions': 'AI Processing-Time Predictions',
  '/optimization': 'OR-Tools Production Optimization',
  '/simulation': 'What-If Scenario Simulation',
  '/reports': 'Reports & Manufacturing Analytics',
  '/settings': 'System & Solver Settings',
};

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const pageTitle = PAGE_TITLES[location.pathname] || 'OptiFactory AI';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <TopBar onMenuClick={() => setSidebarOpen(true)} pageTitle={pageTitle} />
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
