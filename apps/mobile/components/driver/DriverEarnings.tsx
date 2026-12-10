import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useI18n } from '../../hooks/useI18n.ts';
import styled from 'styled-components/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store/hooks.ts';
import { loadDriverHome } from '../../store/slices/driverSlice.ts';
import { usePolling } from '../../hooks/usePolling.ts';
import { formatMoney } from '../../services/money.ts';
import DriverLanguageToggle from '../common/DriverLanguageToggle.tsx';

const DriverEarnings: React.FC = () => {
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const { ledgerBalanceMinor, jobs } = useAppSelector(state => state.driver);

    usePolling(() => dispatch(loadDriverHome()), 30000);

    // The ledger stores integer minor units; the currency comes from the driver's own jobs, never a constant.
    const currency = [...jobs.recent, ...jobs.active].find(j => j.fare)?.fare?.currency ?? null;
    const displayAmount = currency
        ? formatMoney(ledgerBalanceMinor, currency)
        : ledgerBalanceMinor === 0 ? '—' : String(ledgerBalanceMinor / 100);
    const delivered = jobs.recent.filter(j => j.status === 'DELIVERED');

    return (
        <Container edges={['top', 'bottom']}>
            <Header>
                <HeaderText>{t('earnings')}</HeaderText>
                <DriverLanguageToggle />
            </Header>
            <Content>
                <Card>
                    <CardLabel>{t('ledger_balance')}</CardLabel>
                    <Amount>{displayAmount}</Amount>
                    <BreakdownRow>
                        <BreakdownItem>
                            <BreakdownLabel>{t('completed_deliveries')}</BreakdownLabel>
                            <BreakdownValue>{t('trips_count', delivered.length)}</BreakdownValue>
                        </BreakdownItem>
                    </BreakdownRow>
                </Card>

                <Card>
                    <SectionTitle>{t('recent_deliveries')}</SectionTitle>
                    {delivered.length > 0 ? (
                        <TransactionList>
                            {delivered.map(j => (
                                <TransactionRow key={j.id}>
                                    <View>
                                        <TransactionTitle>{j.pickupAddress ?? j.id.slice(0, 8).toUpperCase()}</TransactionTitle>
                                        <TransactionDate>{new Date(j.updatedAt).toLocaleString()}</TransactionDate>
                                    </View>
                                    <TransactionAmount positive>{j.fare ? formatMoney(j.fare.amountMinor, j.fare.currency) : '—'}</TransactionAmount>
                                </TransactionRow>
                            ))}
                        </TransactionList>
                    ) : (
                        <EmptyContainer>
                            <EmptyText>{t('no_recent_deliveries')}</EmptyText>
                        </EmptyContainer>
                    )}
                </Card>
            </Content>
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
const Content = styled(ScrollView)`
    padding: 0 16px;
`;
const Card = styled(View)`
    background-color: ${props => props.theme.colors.card};
    border-radius: ${props => props.theme.borderRadius.l}px;
    padding: 24px;
    margin-bottom: 16px;
`;
const CardLabel = styled(Text)`
    font-size: 16px;
    font-weight: 500;
    color: ${props => props.theme.colors.textSecondary};
    text-align: center;
`;
const Amount = styled(Text)`
    font-size: 40px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
    text-align: center;
    margin-top: 8px;
`;
const SectionTitle = styled(Text)`
    font-size: 18px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
`;
const EmptyContainer = styled(View)`
    padding: 48px 0;
    align-items: center;
`;
const EmptyText = styled(Text)`
    font-size: 16px;
    color: ${props => props.theme.colors.textSecondary};
`;
const EmptySubText = styled(Text)`
    font-size: 14px;
    color: ${props => props.theme.colors.textSecondary};
    opacity: 0.7;
    margin-top: 4px;
`;

const BreakdownRow = styled(View)`
    flex-direction: row;
    justify-content: space-around;
    margin-top: 20px;
    padding-top: 16px;
    border-top-width: 1px;
    border-top-color: ${props => props.theme.colors.border};
`;

const BreakdownItem = styled(View)`
    align-items: center;
`;

const BreakdownLabel = styled(Text)`
    font-size: 12px;
    color: ${props => props.theme.colors.textSecondary};
`;

const BreakdownValue = styled(Text)`
    font-size: 14px;
    font-weight: 600;
    color: ${props => props.theme.colors.text};
    margin-top: 2px;
`;

const TransactionList = styled(View)`
    margin-top: 12px;
`;

const TransactionRow = styled(View)`
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    padding: 12px 0;
    border-bottom-width: 1px;
    border-bottom-color: ${props => props.theme.colors.border};
`;

const TransactionTitle = styled(Text)`
    font-size: 14px;
    font-weight: 500;
    color: ${props => props.theme.colors.text};
`;

const TransactionDate = styled(Text)`
    font-size: 12px;
    color: ${props => props.theme.colors.textSecondary};
    margin-top: 2px;
`;

const TransactionAmount = styled(Text)<{positive?: boolean}>`
    font-size: 14px;
    font-weight: bold;
    color: ${props => props.positive ? '#10B981' : props.theme.colors.textSecondary};
`;

export default DriverEarnings;
