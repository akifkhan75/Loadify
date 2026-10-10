import React from 'react';

export default function BusinessDashboard() {
  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Loadify Business Portal</h1>
        <p className="text-gray-500 mt-2">Manage your organization shipments, bulk imports, and dispatch queues.</p>
      </header>

      <main className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-xl font-semibold mb-4">Bulk Import CSV</h2>
          <div className="border-2 border-dashed border-gray-200 rounded-lg p-8 text-center">
            <p className="text-gray-500 mb-4">Upload a CSV file containing shipment rows.</p>
            <button className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition">
              Select CSV File
            </button>
          </div>
        </section>

        <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-xl font-semibold mb-4">Recurring Templates</h2>
          <ul className="space-y-3">
            <li className="p-3 bg-gray-50 rounded border border-gray-100 flex justify-between items-center">
              <span>Weekly Delivery to Warehouse</span>
              <span className="text-sm bg-green-100 text-green-800 px-2 py-1 rounded">Active</span>
            </li>
          </ul>
          <button className="mt-4 text-blue-600 font-medium hover:underline">
            + Create New Template
          </button>
        </section>
      </main>
    </div>
  );
}
