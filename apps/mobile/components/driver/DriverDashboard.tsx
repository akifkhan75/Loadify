import React, { useState, useEffect } from 'react';
import { View, Switch, ActivityIndicator, FlatList, Text, TouchableOpacity, Modal, TextInput, Alert } from 'react-native';
import { Driver, RideRequest } from '../../types/types.ts';
import { useAppDispatch, useAppSelector } from '../../store/hooks.ts';
import { fetchDashboard, respondToRequest, toggleOnlineStatus } from '../../store/slices/driverSlice.ts';
import ChatModal from '../ChatModal.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import styled from 'styled-components/native';
import { useTheme } from '../../hooks/useTheme.ts';
import { SafeAreaView } from 'react-native-safe-area-context';
import DriverLanguageToggle from '../common/DriverLanguageToggle.tsx';

type ChatTarget = { id: string; name: string, chatId: string };

const RideRequestCard = ({
    request,
    onChat: _onChat,
    onAccept,
    onReject,
    onCounter
}: {
    request: RideRequest;
    onChat?: (chatTarget: ChatTarget) => void;
    onAccept: (request: RideRequest) => void;
    onReject: (request: RideRequest) => void;
    onCounter: (request: RideRequest) => void;
}) => {
    const { t } = useI18n();
    return (
        <CardContainer>
             <CardHeader>
                <View>
                    <FareText>Rs. {request.fare}</FareText>
                    <RouteMetaText>
                        🛣️ {request.distanceKm ? `${request.distanceKm} km` : '28 km'} • {request.estimatedDuration || '~45 mins'}
                    </RouteMetaText>
                </View>
                <BadgeContainer>
                    <VehicleText>{request.vehicle}</VehicleText>
                    <ScheduleBadge>{request.schedule || t('immediate')}</ScheduleBadge>
                </BadgeContainer>
             </CardHeader>
             <LocationInfo>
                <LocationRow>
                    <LocationLabel>{t('from')}:</LocationLabel>
                    <LocationText>{request.from}</LocationText>
                </LocationRow>
                <LocationRow style={{ marginTop: 4 }}>
                    <LocationLabel>{t('to')}:</LocationLabel>
                    <LocationText>{request.to}</LocationText>
                </LocationRow>
             </LocationInfo>
             <CargoRow>
                 <CargoText>📦 {t('cargo')}: {request.cargoDescription || t('commercial_freight')} ({request.weightKg ? `${request.weightKg.toLocaleString()} kg` : '1,500 kg'})</CargoText>
             </CargoRow>
             <CardActions>
                <ActionButton color="reject" onPress={() => onReject(request)}>
                    <ActionButtonText color="reject">{t('reject')}</ActionButtonText>
                </ActionButton>
                <ActionButton color="counter" onPress={() => onCounter(request)}>
                    <ActionButtonText color="counter">{t('propose')}</ActionButtonText>
                </ActionButton>
                <ActionButton color="accept" onPress={() => onAccept(request)}>
                    <ActionButtonText color="accept">{t('accept')}</ActionButtonText>
                </ActionButton>
             </CardActions>
        </CardContainer>
    );
};

const DriverDashboard: React.FC = () => {
    const { t } = useI18n();
    const { theme } = useTheme();
    const dispatch = useAppDispatch();
    const { account } = useAppSelector(state => state.auth);
    const driver = account as Driver;
    const { isOnline, requests, status } = useAppSelector(state => state.driver);
    const isLoading = status === 'loading';

    const [isChatOpen, setIsChatOpen] = useState(false);
    const [chatTarget, setChatTarget] = useState<ChatTarget | null>(null);
    const [counterTarget, setCounterTarget] = useState<RideRequest | null>(null);
    const [counterFare, setCounterFare] = useState('');

    useEffect(() => {
        if (driver?.id) {
            dispatch(fetchDashboard(driver.id));
        }
    }, [driver?.id, dispatch]);
    
    if (!driver) return null;

    const handleAccept = (req: RideRequest) => {
        dispatch(respondToRequest({ requestId: req.id, response: 'accepted' }));
        Alert.alert(t('ride_accepted'), t('ride_added_to_bookings'));
    };

    const handleReject = (req: RideRequest) => {
        dispatch(respondToRequest({ requestId: req.id, response: 'rejected' }));
    };

    const handleOpenCounter = (req: RideRequest) => {
        setCounterTarget(req);
        setCounterFare(req.fare.toString());
    };

    const handleSubmitCounter = () => {
        if (!counterTarget) return;
        const parsed = parseInt(counterFare, 10);
        if (isNaN(parsed) || parsed <= 0) {
            Alert.alert(t('invalid_fare_title'), t('invalid_fare_desc'));
            return;
        }
        dispatch(respondToRequest({
            requestId: counterTarget.id,
            response: 'offer_sent',
            newFare: parsed
        }));
        setCounterTarget(null);
        Alert.alert(t('offer_sent'), t('counter_submitted_desc', `Rs. ${parsed.toLocaleString()}`));
    };

    return (
        <Container edges={['top', 'bottom']}>
            <Header>
                <View style={{ flex: 1, marginRight: 8 }}>
                    <WelcomeText>{t('welcome_back', driver.name ? driver.name.split(' ')[0] : 'Driver')}</WelcomeText>
                    <StatusText isOnline={isOnline}>{isOnline ? t('you_are_online') : t('you_are_offline')}</StatusText>
                </View>
                <HeaderActions>
                    <DriverLanguageToggle style={{ marginRight: 8 }} />
                    <Switch
                        value={isOnline}
                        onValueChange={() => { dispatch(toggleOnlineStatus()); }}
                        trackColor={{ false: "#767577", true: theme.colors.primary }}
                        thumbColor={"#f4f3f4"}
                    />
                </HeaderActions>
            </Header>
            <FlatList
                data={requests}
                keyExtractor={(item) => item.id.toString()}
                renderItem={({item}) => (
                    <RideRequestCard
                        request={item}
                        onChat={(target) => {
                            setChatTarget(target);
                            setIsChatOpen(true);
                        }}
                        onAccept={handleAccept}
                        onReject={handleReject}
                        onCounter={handleOpenCounter}
                    />
                )}
                ListHeaderComponent={<ListHeaderText>{t('incoming_requests')}</ListHeaderText>}
                ListEmptyComponent={
                    <EmptyContainer>
                        {isLoading ? (
                            <ActivityIndicator size="large" color={theme.colors.primary} />
                        ) : (
                            <EmptyText>{isOnline ? t('no_new_requests') : t('go_online_to_receive_requests')}</EmptyText>
                        )}
                    </EmptyContainer>
                }
                contentContainerStyle={{paddingHorizontal: 16}}
            />
            {isChatOpen && chatTarget && (
                <ChatModal 
                    isVisible={isChatOpen} 
                    onClose={() => setIsChatOpen(false)}
                    chatId={chatTarget.chatId}
                    currentUserId={driver.id}
                    otherUserName={chatTarget.name}
                />
            )}

            {/* Counter-Offer Modal */}
            <Modal visible={!!counterTarget} transparent animationType="fade">
                <ModalOverlay>
                    <ModalCard>
                        <ModalTitle>{t('counter_offer')}</ModalTitle>
                        <Text style={{ color: '#666', marginBottom: 12 }}>
                            {t('original_fare', counterTarget?.fare ? `Rs. ${counterTarget.fare.toLocaleString()}` : '0')}
                        </Text>
                        <CounterInput
                            value={counterFare}
                            onChangeText={setCounterFare}
                            keyboardType="numeric"
                            placeholder={t('proposed_fare_placeholder')}
                        />
                        <ModalActions>
                            <ModalButton onPress={() => setCounterTarget(null)}>
                                <ModalButtonText>{t('cancel')}</ModalButtonText>
                            </ModalButton>
                            <ModalButton primary onPress={handleSubmitCounter}>
                                <ModalButtonText primary>{t('send_offer')}</ModalButtonText>
                            </ModalButton>
                        </ModalActions>
                    </ModalCard>
                </ModalOverlay>
            </Modal>
        </Container>
    );
};

// Styled components
const Container = styled(SafeAreaView)`
    flex: 1;
    background-color: ${props => props.theme.colors.background};
`;
const Header = styled(View)`
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    padding: 16px;
    margin-bottom: 16px;
`;
const HeaderActions = styled(View)`
    flex-direction: row;
    align-items: center;
`;
const WelcomeText = styled(Text)`
    font-size: 24px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
`;
const StatusText = styled(Text)<{isOnline: boolean}>`
    font-size: 14px;
    color: ${props => props.isOnline ? props.theme.colors.success : props.theme.colors.textSecondary};
`;
const ListHeaderText = styled(Text)`
    font-size: 20px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
    margin-bottom: 16px;
`;
const EmptyContainer = styled(View)`
    flex: 1;
    justify-content: center;
    align-items: center;
    padding: 64px;
    background-color: ${props => props.theme.colors.card};
    border-radius: ${props => props.theme.borderRadius.l}px;
`;
const EmptyText = styled(Text)`
    font-size: 16px;
    color: ${props => props.theme.colors.textSecondary};
    text-align: center;
`;
const CardContainer = styled(View)`
    background-color: ${props => props.theme.colors.card};
    border-radius: ${props => props.theme.borderRadius.l}px;
    padding: 16px;
    margin-bottom: 16px;
    elevation: 3;
`;
const CardHeader = styled(View)`
    flex-direction: row;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 12px;
`;
const FareText = styled(Text)`
    font-size: 24px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
`;
const RouteMetaText = styled(Text)`
    font-size: 12px;
    color: ${props => props.theme.colors.textSecondary};
    margin-top: 2px;
`;
const BadgeContainer = styled(View)`
    align-items: flex-end;
`;
const VehicleText = styled(Text)`
    font-size: 13px;
    font-weight: 600;
    color: ${props => props.theme.colors.text};
`;
const ScheduleBadge = styled(Text)`
    font-size: 11px;
    color: #F59E0B;
    background-color: rgba(245, 158, 11, 0.1);
    padding: 2px 6px;
    border-radius: 4px;
    margin-top: 4px;
`;
const CargoRow = styled(View)`
    margin-top: 8px;
    padding-top: 8px;
    border-top-width: 1px;
    border-top-color: ${props => props.theme.colors.border};
`;
const CargoText = styled(Text)`
    font-size: 12px;
    font-weight: 500;
    color: ${props => props.theme.colors.textSecondary};
`;
const LocationInfo = styled(View)`
    border-top-width: 1px;
    border-top-color: ${props => props.theme.colors.border};
    padding-top: 12px;
`;
const LocationRow = styled(View)`
    flex-direction: row;
`;
const LocationLabel = styled(Text)`
    font-weight: 600;
    color: ${props => props.theme.colors.textSecondary};
    width: 50px;
`;
const LocationText = styled(Text)`
    flex: 1;
    color: ${props => props.theme.colors.text};
`;
const CardActions = styled(View)`
    flex-direction: row;
    margin-top: 16px;
    justify-content: space-between;
`;
const ActionButton = styled(TouchableOpacity)<{color: 'accept' | 'reject' | 'counter'}>`
    flex: 1;
    padding: 12px;
    border-radius: ${props => props.theme.borderRadius.m}px;
    background-color: ${props => 
        props.color === 'accept' ? props.theme.colors.primary : 
        props.color === 'counter' ? '#F59E0B' :
        props.theme.colors.background};
    margin: 0 4px;
    align-items: center;
`;
const ActionButtonText = styled(Text)<{color: 'accept' | 'reject' | 'counter'}>`
    font-weight: bold;
    color: ${props => props.color === 'accept' || props.color === 'counter' ? '#FFFFFF' : props.theme.colors.text};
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
const CounterInput = styled(TextInput)`
    border-width: 1px;
    border-color: ${props => props.theme.colors.border};
    border-radius: ${props => props.theme.borderRadius.m}px;
    padding: 12px;
    font-size: 18px;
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

export default DriverDashboard;
