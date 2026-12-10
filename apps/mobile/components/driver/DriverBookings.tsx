import React, { useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, TextInput, Modal, ActivityIndicator } from 'react-native';
import type { ApiDriverJob } from '@loadify/types';
import { useI18n } from '../../hooks/useI18n.ts';
import styled from 'styled-components/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store/hooks.ts';
import { advanceJob, completePickup, completeDelivery, recordCashCollected, loadDriverHome } from '../../store/slices/driverSlice.ts';
import DriverLanguageToggle from '../common/DriverLanguageToggle.tsx';
import ChatModal from '../ChatModal.tsx';
import { HANDOVER_CODE_LENGTH, isValidHandoverCode, sanitizeHandoverCode } from '../../services/handover.ts';
import { nextStep } from '../../services/driverJob.ts';
import { formatMoney } from '../../services/money.ts';
import { statusKey } from '../../services/journey.ts';
import { usePolling } from '../../hooks/usePolling.ts';

type BookingTab = 'upcoming' | 'current' | 'past';

const where = (address: string | null, lat: number | null, lng: number | null) =>
    address ?? (lat != null && lng != null ? `${lat.toFixed(4)}, ${lng.toFixed(4)}` : '—');

const DriverBookings: React.FC = () => {
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const { account } = useAppSelector(state => state.auth);
    const { jobs, busy, error, loading, loaded } = useAppSelector(state => state.driver);
    const [activeTab, setActiveTab] = useState<BookingTab>('current');
    const [codeFor, setCodeFor] = useState<{ job: ApiDriverJob; kind: 'pickup' | 'delivery' } | null>(null);
    const [otpCode, setOtpCode] = useState('');
    const [codeError, setCodeError] = useState<string | null>(null);
    const [chatJob, setChatJob] = useState<ApiDriverJob | null>(null);
    // A ref (not state) so a fast second tap is ignored before the first request has re-rendered anything.
    const submittingCode = useRef(false);

    usePolling(() => dispatch(loadDriverHome()), 10000, !!account);

    const tabLabels: Record<BookingTab, string> = {
        upcoming: t('upcoming'),
        current: t('current'),
        past: t('past'),
    };

    const upcoming = jobs.active.filter(j => j.status === 'ACCEPTED' && j.pickupTime && new Date(j.pickupTime).getTime() > Date.now());
    const current = jobs.active.filter(j => !upcoming.includes(j)).concat(jobs.recent.filter(j => nextStep(j)?.kind === 'collect_cash'));
    const past = jobs.recent.filter(j => nextStep(j) === null);

    const closeCode = () => { setCodeFor(null); setOtpCode(''); setCodeError(null); };

    const submitCode = async () => {
        if (!codeFor) return;
        const code = sanitizeHandoverCode(otpCode);
        if (!isValidHandoverCode(code)) {
            setCodeError(t('invalid_otp_desc'));
            return;
        }
        if (submittingCode.current) return;
        submittingCode.current = true;
        const { job, kind } = codeFor;
        try {
            const result = await dispatch((kind === 'pickup' ? completePickup : completeDelivery)({ shipmentId: job.id, code }));
            // The slice reports failures; close only when the server accepted the code.
            if (result.meta.requestStatus === 'fulfilled') closeCode();
            else setCodeError(String((result as any).payload ?? t('invalid_otp_desc')));
        } finally {
            submittingCode.current = false;
        }
    };

    const onPrimary = (job: ApiDriverJob) => {
        const step = nextStep(job);
        if (!step) return;
        if (step.kind === 'transition') dispatch(advanceJob({ shipmentId: job.id, to: step.to }));
        else if (step.kind === 'pickup_code') { setCodeFor({ job, kind: 'pickup' }); setOtpCode(''); setCodeError(null); }
        else if (step.kind === 'delivery_code') { setCodeFor({ job, kind: 'delivery' }); setOtpCode(''); setCodeError(null); }
        else dispatch(recordCashCollected(job.id));
    };

    const renderJob = (job: ApiDriverJob, withAction: boolean) => {
        const step = nextStep(job);
        const isBusy = busy === job.id;
        const amount = job.fare ? formatMoney(job.fare.amountMinor, job.fare.currency) : '—';
        return (
            <JobCard key={job.id}>
                <JobHeader>
                    <JobTitle>{t('active_shipment', job.id.slice(0, 8).toUpperCase())}</JobTitle>
                    <FareBadge>{amount}</FareBadge>
                </JobHeader>
                <LocationSection>
                    <LocRow>
                        <LocDot color="#10B981" />
                        <LocLabel>{t('pickup')}: {where(job.pickupAddress, job.pickupLat, job.pickupLng)}</LocLabel>
                    </LocRow>
                    <LocLine />
                    <LocRow>
                        <LocDot color="#EF4444" />
                        <LocLabel>{t('dropoff')}: {where(job.dropoffAddress, job.dropoffLat, job.dropoffLng)}</LocLabel>
                    </LocRow>
                </LocationSection>
                <StatusBanner>
                    <StatusText>{t(statusKey(job.status))}</StatusText>
                </StatusBanner>
                {step?.kind === 'collect_cash' ? <EmptySubText>{t('cash_due_banner', amount)}</EmptySubText> : null}
                {withAction && step ? (
                    step.kind === 'collect_cash' ? (
                        <CashButton onPress={() => onPrimary(job)} disabled={isBusy}>
                            {isBusy ? <ActivityIndicator color="white" /> : <CashButtonText>{t('confirm_cash_collection', amount)}</CashButtonText>}
                        </CashButton>
                    ) : (
                        <ActionButton onPress={() => onPrimary(job)} disabled={isBusy}>
                            {isBusy ? <ActivityIndicator color="white" /> : <ActionButtonText>{t(step.labelKey)}</ActionButtonText>}
                        </ActionButton>
                    )
                ) : null}
                {withAction && job.chatId ? (
                    <TouchableOpacity onPress={() => setChatJob(job)} style={{ marginTop: 12, alignItems: 'center' }}>
                        <StatusText>{t('chat_with', job.customerFirstName ?? t('customer_label'))}</StatusText>
                    </TouchableOpacity>
                ) : null}
            </JobCard>
        );
    };

    const renderList = (list: ApiDriverJob[], withAction: boolean) => {
        if (!loaded && loading) {
            return <Content><ActivityIndicator /></Content>;
        }
        if (list.length === 0) {
            return (
                <Content>
                    <EmptyText>{t('no_bookings', tabLabels[activeTab].toLowerCase())}</EmptyText>
                    <EmptySubText>{t('bookings_appear_here', tabLabels[activeTab].toLowerCase())}</EmptySubText>
                </Content>
            );
        }
        return <ScrollView contentContainerStyle={{ padding: 16 }}>{list.map(j => renderJob(j, withAction))}</ScrollView>;
    };

    return (
        <Container edges={['top', 'bottom']}>
            <Header>
                <HeaderText>{t('my_bookings')}</HeaderText>
                <DriverLanguageToggle />
            </Header>
            <TabContainer>
                {(Object.keys(tabLabels) as BookingTab[]).map(tab => (
                    <TabButton key={tab} onPress={() => setActiveTab(tab)} isActive={activeTab === tab}>
                        <TabText isActive={activeTab === tab}>{tabLabels[tab]}</TabText>
                    </TabButton>
                ))}
            </TabContainer>
            {error ? <EmptySubText style={{ color: '#c0392b' }}>{error}</EmptySubText> : null}

            {activeTab === 'current' ? renderList(current, true) : activeTab === 'upcoming' ? renderList(upcoming, true) : renderList(past, false)}

            {chatJob && account ? (
                <ChatModal
                    isVisible
                    onClose={() => setChatJob(null)}
                    chatId={chatJob.chatId!}
                    currentUserId={account.id}
                    otherUserName={chatJob.customerFirstName ?? t('customer_label')}
                />
            ) : null}

            <Modal visible={!!codeFor} transparent animationType="fade">
                <ModalOverlay>
                    <ModalCard>
                        <ModalTitle>{codeFor?.kind === 'pickup' ? t('enter_pickup_code') : t('enter_delivery_otp')}</ModalTitle>
                        <Text style={{ color: '#666', marginBottom: 12 }}>
                            {codeFor?.kind === 'pickup' ? t('ask_customer_pickup_code') : t('ask_customer_otp')}
                        </Text>
                        <OtpInput
                            value={otpCode}
                            onChangeText={(v: string) => setOtpCode(sanitizeHandoverCode(v))}
                            keyboardType="number-pad"
                            maxLength={HANDOVER_CODE_LENGTH}
                            placeholder={t('six_digit_code_placeholder')}
                        />
                        {codeError ? <Text style={{ color: '#c0392b', marginTop: 6 }}>{codeError}</Text> : null}
                        <ModalActions>
                            <ModalButton onPress={closeCode}>
                                <ModalButtonText>{t('cancel')}</ModalButtonText>
                            </ModalButton>
                            <ModalButton primary onPress={submitCode} disabled={!!codeFor && busy === codeFor.job.id}>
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
