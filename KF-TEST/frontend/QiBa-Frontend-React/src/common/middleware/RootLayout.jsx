import React from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { setNavigate } from './NavigationService';

const RootLayout = () => {
    const navigate = useNavigate();

    React.useEffect(() => {
        setNavigate(navigate);
    }, [navigate]);

    return <Outlet />;
};

export default RootLayout;
