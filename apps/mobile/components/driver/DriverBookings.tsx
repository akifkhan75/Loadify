import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, TextInput, Modal, Alert } from 'react-native';
import { useI18n } from '../../hooks/useI18n.ts';
import styled from 'styled-components/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../store/hooks.ts';
import { completeDeliveryWithOtpThunk, confirmCashCollectedThunk } from '../../store/slices/driverSlice.ts';
import DriverLanguageToggle from '../common/DriverLanguageToggle.tsx';
import { HANDOVER_CODE_LENGTH, isValidHandoverCode, sanitizeHandoverCode } from '../../services/handover.ts';

type BookingTab = 'upcoming' | 'current' | 'past';
type TripStep = 'EN_ROUTE_PICKUP' | 'ARRIVED_AT_PICKUP' | 'IN_TRANSIT' | 'ARRIVED_AT_DELIVERY' | 'DELIVERED';

const DriverBookings: React.FC = () => {
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const [activeTab, setActiveTab] = useState<BookingTab>('current');
    
    // Active trip state for driver demo / flow
    const [hasActiveJob, setHasActiveJob] = useState(true);
    const [tripStep, setTripStep] = useState<TripStep>('EN_ROUTE_PICKUP');
    const [isOtpModalOpen, setOtpModalOpen] = useState(false);
    const [otpCode, setOtpCode] = useState('');
    const [isCashCollected, setIsCashCollected] = useState(false);

    const tabLabels: Record<BookingTab, string> = {
        upcoming: t('upcoming'),
        current: t('current'),
        past: t('past'),
    };

    const handleAdvanceTrip = () => {
        switch (tripStep) {
            case 'EN_ROUTE_PICKUP':
                setTripStep('ARRIVED_AT_PICKUP');
                break;
            case 'ARRIVED_AT_PICKUP':
                setTripStep('IN_TRANSIT');
                break;
            case 'IN_TRANSIT':
                setTripStep('ARRIVED_AT_DELIVERY');
                break;
            case 'ARRIVED_AT_DELIVERY':
                setOtpModalOpen(true);
                break;
            default:
                break;
        }
    };

    const [isVerifying, setIsVerifying] = useState(false);

    const handleVerifyOtp = async () => {
        const code = sanitizeHandoverCode(otpCode);
        if (!isValidHandoverCode(code)) {
            Alert.alert(t('invalid_otp_title'), t('invalid_otp_desc'));
            return;
        }
        if (isVerifying) return;
        setIsVerifying(true);
        try {
            const result = await dispatch(completeDeliveryWithOtpThunk({ shipmentId: 'active-job-1', otpCode: code }));
            // Only mark the trip delivered when the server accepted the code.
            if (completeDeliveryWithOtpThunk.fulfilled.match(result)) {
                setOtpModalOpen(false);
                setOtpCode('');
                setTripStep('DELIVERED');
                Alert.alert(t('delivery_verified_title'), t('delivery_verified_desc'));
            } else {
                Alert.alert(t('delivery_not_verified_title'), String(result.payload ?? t('invalid_otp_desc')));
            }
        } finally {
            setIsVerifying(false);
        }
    };

    const handleCollectCash = () => {
        dispatch(confirmCashCollectedThunk('active-job-1'));
        setIsCashCollected(true);
        Alert.alert(t('cash_collected'), t('cash_recorded_desc', 'Rs. 2,500'));
        setHasActiveJob(false);
    };

    const renderCurrentTrip = () => {
        if (!hasActiveJob) {
            return (
                <Content>
                    <EmptyText>{t('no_bookings', tabLabels[activeTab].toLowerCase())}</EmptyText>
                    <EmptySubText>{t('bookings_appear_here', tabLabels[activeTab].toLowerCase())}</EmptySubText>
                </Content>
            );
        }

        return (
            <ScrollView contentContainerStyle={{ padding: 16 }}>
                <JobCard>
                    <JobHeader>
                        <JobTitle>{t('active_shipment', 'LDF-9102')}</JobTitle>
                        <FareBadge>Rs. 2,500</FareBadge>
                    </JobHeader>

                    <LocationSection>
                        <LocRow>
                            <LocDot color="#10B981" />
                            <LocLabel>{t('pickup')}: Gulberg III, Lahore</LocLabel>
                        </LocRow>
                        <LocLine />
                        <LocRow>
                            <LocDot color="#EF4444" />
                            <LocLabel>{t('dropoff')}: DHA Phase 6, Lahore</LocLabel>
                        </LocRow>
                    </LocationSection>

                    <StatusBanner>
                        <StatusText>
                            {tripStep === 'EN_ROUTE_PICKUP' && t('en_route_pickup')}
                            {tripStep === 'ARRIVED_AT_PICKUP' && t('arrived_at_pickup')}
                            {tripStep === 'IN_TRANSIT' && t('in_transit')}
                            {tripStep === 'ARRIVED_AT_DELIVERY' && t('arrived_at_delivery')}
                            {tripStep === 'DELIVERED' && t('delivered_pending_cash')}
                        </StatusText>
                    </StatusBanner>

                    {tripStep !== 'DELIVERED' ? (
                        <ActionButton onPress={handleAdvanceTrip}>
                            <ActionButtonText>
                                {tripStep === 'EN_ROUTE_PICKUP' && t('mark_arrived_pickup')}
                                {tripStep === 'ARRIVED_AT_PICKUP' && t('start_trip')}
                                {tripStep === 'IN_TRANSIT' && t('mark_arrived_delivery')}
                                {tripStep === 'ARRIVED_AT_DELIVERY' && t('complete_delivery_otp')}
                            </ActionButtonText>
                        </ActionButton>
                    ) : (
                        <CashButton onPress={handleCollectCash} disabled={isCashCollected}>
                            <CashButtonText>
                                {isCashCollected ? t('cash_collected') : t('confirm_cash_collection', 'Rs. 2,500')}
                            </CashButtonText>
                        </CashButton>
                    )}
                </JobCard>
            </ScrollView>
        );
    };

    return (
        <Container edges={['top', 'bottom']}>
             <Header>
                <HeaderText>{t('my_bookings')}</HeaderText>
                <DriverLanguageToggle />
            </Header>
            <TabContainer>
                {(Object.keys(tabLabels) as BookingTab[]).map(tab => (
                     <TabButton 
                        key={tab}
                        onPress={() => setActiveTab(tab)} 
                        isActive={activeTab === tab}
                    >
                        <TabText isActive={activeTab === tab}>{tabLabels[tab]}</TabText>
                    </TabButton>
                ))}
            </TabContainer>

            {activeTab === 'current' ? (
                renderCurrentTrip()
            ) : (
                <Content>
                     <EmptyText>{t('no_bookings', tabLabels[activeTab].toLowerCase())}</EmptyText>
                     <EmptySubText>{t('bookings_appear_here', tabLabels[activeTab].toLowerCase())}</EmptySubText>
                </Content>
            )}

            {/* OTP Modal */}
            <Modal visible={isOtpModalOpen} transparent animationType="fade">
                <ModalOverlay>
                    <ModalCard>
                        <ModalTitle>{t('enter_delivery_otp')}</ModalTitle>
                        <Text style={{ color: '#666', marginBottom: 12 }}>
                            {t('ask_customer_otp')}
                        </Text>
                        <OtpInput
                            value={otpCode}
                            onChangeText={(v: string) => setOtpCode(sanitizeHandoverCode(v))}
                            keyboardType="number-pad"
                            maxLength={HANDOVER_CODE_LENGTH}
                            placeholder={t('six_digit_code_placeholder')}
                        />
                        <ModalActions>
                            <ModalButton onPress={() => setOtpModalOpen(false)}>
                                <ModalButtonText>{t('cancel')}</ModalButtonText>
                            </ModalButton>
                            <ModalButton primary onPress={handleVerifyOtp}>
                                <ModalButtonText primary>{t('verify_and_complete')}</ModalButtonText>
                            </ModalButton>
                        </ModalActions>
                    </ModalCard>
                </ModalOverlay>
            </Modal>
        </Container>
    );
};

const Container = styled(SafeAreaView)`
    flex: 1;
    background-color: ${props => props.theme.colors.background};
`;
const Header = styled(View)`
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    padding: 16px;
`;
const HeaderText = styled(Text)`
    font-size: 22px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
`;
const TabContainer = styled(View)`
    flex-direction: row;
    background-color: ${props => props.theme.colors.card};
    border-radius: ${props => props.theme.borderRadius.m}px;
    padding: 4px;
    margin: 0 16px 16px;
`;
const TabButton = styled(TouchableOpacity)<{isActive: boolean}>`
    flex: 1;
    padding: 12px;
    border-radius: ${props => props.theme.borderRadius.s}px;
    background-color: ${props => props.isActive ? props.theme.colors.primary : 'transparent'};
`;
const TabText = styled(Text)<{isActive: boolean}>`
    font-size: 14px;
    font-weight: 600;
    text-align: center;
    color: ${props => props.isActive ? props.theme.colors.card : props.theme.colors.textSecondary};
`;
const Content = styled(View)`
    flex: 1;
    justify-content: center;
    align-items: center;
    padding: 16px;
`;
const EmptyText = styled(Text)`
    font-size: 18px;
    font-weight: 600;
    color: ${props => props.theme.colors.text};
`;
const EmptySubText = styled(Text)`
    font-size: 14px;
    color: ${props => props.theme.colors.textSecondary};
    margin-top: 8px;
    text-align: center;
`;

const JobCard = styled(View)`
    background-color: ${props => props.theme.colors.card};
    border-radius: ${props => props.theme.borderRadius.l}px;
    padding: 20px;
    elevation: 3;
`;
const JobHeader = styled(View)`
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
`;
const JobTitle = styled(Text)`
    font-size: 18px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
`;
const FareBadge = styled(Text)`
    font-size: 18px;
    font-weight: bold;
    color: ${props => props.theme.colors.primary};
`;
const LocationSection = styled(View)`
    margin-bottom: 16px;
`;
const LocRow = styled(View)`
    flex-direction: row;
    align-items: center;
`;
const LocDot = styled(View)<{color: string}>`
    width: 10px;
    height: 10px;
    border-radius: 5px;
    background-color: ${props => props.color};
    margin-right: 12px;
`;
const LocLine = styled(View)`
    width: 2px;
    height: 16px;
    background-color: #CBD5E1;
    margin-left: 4px;
    margin-top: 2px;
    margin-bottom: 2px;
`;
const LocLabel = styled(Text)`
    font-size: 14px;
    color: ${props => props.theme.colors.text};
`;
const StatusBanner = styled(View)`
    background-color: ${props => props.theme.colors.background};
    padding: 12px;
    border-radius: ${props => props.theme.borderRadius.m}px;
    margin-bottom: 16px;
`;
const StatusText = styled(Text)`
    font-size: 14px;
    font-weight: 600;
    color: ${props => props.theme.colors.primary};
    text-align: center;
`;
const ActionButton = styled(TouchableOpacity)`
    background-color: ${props => props.theme.colors.primary};
    padding: 16px;
    border-radius: ${props => props.theme.borderRadius.m}px;
    align-items: center;
`;
const ActionButtonText = styled(Text)`
    color: white;
    font-size: 16px;
    font-weight: bold;
`;
const CashButton = styled(TouchableOpacity)`
    background-color: #10B981;
    padding: 16px;
    border-radius: ${props => props.theme.borderRadius.m}px;
    align-items: center;
`;
const CashButtonText = styled(Text)`
    color: white;
    font-size: 16px;
    font-weight: bold;
`;

const ModalOverlay = styled(View)`
    flex: 1;
    background-color: rgba(0, 0, 0, 0.5);
    justify-content: center;
    align-items: center;
    padding: 24px;
`;
const ModalCard = styled(View)`
    background-color: ${props => props.theme.colors.card};
    border-radius: ${props => props.theme.borderRadius.l}px;
    padding: 24px;
    width: 100%;
    elevation: 5;
`;
const ModalTitle = styled(Text)`
    font-size: 20px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
    margin-bottom: 8px;
`;
const OtpInput = styled(TextInput)`
    border-width: 1px;
    border-color: ${props => props.theme.colors.border};
    border-radius: ${props => props.theme.borderRadius.m}px;
    padding: 12px;
    font-size: 22px;
    text-align: center;
    letter-spacing: 8px;
    color: ${props => props.theme.colors.text};
    margin-bottom: 20px;
`;
const ModalActions = styled(View)`
    flex-direction: row;
    justify-content: flex-end;
`;
const ModalButton = styled(TouchableOpacity)<{primary?: boolean}>`
    padding: 10px 16px;
    border-radius: ${props => props.theme.borderRadius.s}px;
    background-color: ${props => props.primary ? props.theme.colors.primary : 'transparent'};
    margin-left: 8px;
`;
const ModalButtonText = styled(Text)<{primary?: boolean}>`
    font-weight: 600;
    color: ${props => props.primary ? '#FFFFFF' : props.theme.colors.textSecondary};
`;

export default DriverBookings;
