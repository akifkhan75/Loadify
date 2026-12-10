import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAppSelector, useAppDispatch } from '../../store/hooks.ts';
import { logout } from '../../store/slices/authSlice.ts';
import { loadDriverHome, resetDriver } from '../../store/slices/driverSlice.ts';
import { usePolling } from '../../hooks/usePolling.ts';
import WaitingForApproval from './WaitingForApproval.tsx';
import DriverNavigator from '../../navigation/DriverNavigator.tsx';

const DriverHome: React.FC = () => {
    const { account } = useAppSelector(state => state.auth);
    const { verificationStatus, loaded } = useAppSelector(state => state.driver);
    const dispatch = useAppDispatch();

    // Approval is decided by the server, never inferred on the device.
    usePolling(() => dispatch(loadDriverHome()), 20000, !!account);

    const handleLogout = () => {
        dispatch(resetDriver());
        dispatch(logout());
    };

    if (!account) return null;
    if (!loaded) {
        return (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <ActivityIndicator />
            </View>
        );
    }
    if (verificationStatus !== 'APPROVED') {
        return <WaitingForApproval onLogout={handleLogout} />;
    }
    return <DriverNavigator />;
};

export default DriverHome;
