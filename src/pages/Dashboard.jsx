import { useState, useCallback } from 'react';
import Navbar from '../components/Navbar';
import HabitTracker from '../components/HabitTracker';
import TodoList from '../components/TodoList';
import UpcomingEvents from '../components/UpcomingEvents';
import ProductivityChart from '../components/ProductivityChart';
import Partners from '../components/Partners';

export default function Dashboard({ user }) {
    const [chartRefreshKey, setChartRefreshKey] = useState(0);

    const handleDataChange = useCallback(() => {
        setChartRefreshKey((prev) => prev + 1);
    }, []);

    return (
        <div className="dashboard-page">
            <Navbar user={user} />
            <main className="dashboard-main">
                <div className="dashboard-grid">
                    <div className="grid-left">
                        <HabitTracker user={user} onDataChange={handleDataChange} />
                        <ProductivityChart user={user} refreshKey={chartRefreshKey} />
                    </div>
                    <div className="grid-right">
                        <TodoList user={user} />
                        <UpcomingEvents user={user} />
                        <Partners user={user} />
                    </div>
                </div>
            </main>
        </div>
    );
}
