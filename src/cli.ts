#!/usr/bin/env node

import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { loginWithBrowser, loginWithDevice } from "./auth-session.js";
import { canonicalRegistrationScope } from "./oauth.js";
import { refreshPersistenceMessages } from "./agent-client.js";
import { launchBrowser } from "./browser.js";
import { checkIdentity, getPayment as getAgentPayment, listPayments as listAgentPayments, getLead as getAgentLead, listLeads as listAgentLeads, getCustomer as getAgentCustomer, listCustomers as listAgentCustomers, previewCustomerUpdate, executeCustomerUpdate, customerUpdateStatus, bookingCapabilities, upcomingBookings, type AgentResult, type CustomerListOptions, type PaymentListOptions, type PersistCredentials } from "./agent-client.js";
import { previewLeadUpdate, executeLeadUpdate, leadUpdateStatus } from "./agent-client.js";
import { previewCustomerCreate, executeCustomerCreate, customerCreateStatus,
  previewLeadCreate, executeLeadCreate, leadCreateStatus } from "./agent-client.js";
import { previewLeadPromotion, executeLeadPromotion, leadPromotionStatus } from "./agent-client.js";
import { previewPaymentReceived, executePaymentReceived, paymentReceivedStatus } from "./agent-client.js";
import { previewQuoteCreate, executeQuoteCreate, quoteCreateStatus,
  previewQuoteUpdate, executeQuoteUpdate, quoteUpdateStatus } from "./agent-client.js";
import { previewQuoteAccept, executeQuoteAccept, quoteAcceptStatus } from "./agent-client.js";
import { previewQuoteDecline, executeQuoteDecline, quoteDeclineStatus } from "./agent-client.js";
import { previewServiceCreate, executeServiceCreate, serviceCreateStatus } from "./agent-client.js";
import { previewServiceUpdate, executeServiceUpdate, serviceUpdateStatus } from "./agent-client.js";
import { previewServiceTransition, executeServiceTransition, serviceTransitionStatus } from "./agent-client.js";
import { previewServiceDelivery, executeServiceDelivery, serviceDeliveryStatus } from "./agent-client.js";
import { previewServiceDeposit, executeServiceDeposit, serviceDepositStatus } from "./agent-client.js";
import { validServiceDepositTerms } from "./service-deposit-response.js";
import { readServiceHistory, readServicePayments } from "./agent-client.js";
import { validServiceHistoryOptions } from "./service-history-contract.js";
import { validServicePaymentOptions } from "./service-payment-contract.js";
import { readCommunications } from "./agent-client.js";
import { validCommunicationOptions, validCommunicationResource, type CommunicationResource } from "./communication-contract.js";
import { validPaymentQuery } from "./payment-contract.js";
import { validReceivedPaymentId } from "./payment-received-response.js";
import { getExpense, listExpenses, writeExpense } from "./agent-client.js";
import { validExpenseWriteFields, type ExpenseWriteInvocation, type ExpenseWriteOperation } from "./expense-write-response.js";
import { validExpenseListOptions } from "./expense-contract.js";
import { getExpenseSchedule, listExpenseSchedules } from "./agent-client.js";
import { validExpenseScheduleListOptions } from "./expense-schedule-contract.js";
import { readChanges, readApprovalReceipt, readQuoteProposal, readRecordProposal, readServiceProposal, readExpenseProposal } from "./write-input.js";
import { credentialStore, isCommittedCredentialCleanupFailure } from "./credential-store.js";
import { isUncertainCredentialPersistence, uncertainCredentialPersistenceError } from "./credential-cleanup.js";
import { validResourceId } from "./canonical-crm-client.js";
import { CRM_SEARCH_LIMIT_MESSAGE, validSalesSearch } from "./search-contract.js";
import { receivedPaymentSummary } from "./agent-client.js";
import { validPaymentSummaryOptions } from "./payment-summary-contract.js";
import { readTaxReport } from "./agent-client.js";
import { validTaxReportOptions, type TaxReportOptions } from "./tax-report-contract.js";
import { readMarginReport, readSalesReport, readOperatingExpenseReport } from "./agent-client.js";
import { validSalesReportOptions, type SalesReportOptions } from "./operational-sales-report.js";
import { validMarginReportOptions, type MarginReportOptions } from "./margin-report-contract.js";
import { validOperatingExpenseReportOptions, type OperatingExpenseReportOptions } from "./operating-expense-report.js";
import { validBookingSummaryOptions } from "./booking-contract.js";
import { getQuote, listQuotes, getService, listServices, getCatalogItem, listCatalog } from "./agent-client.js";
import { validCatalogReadFields } from "./catalog-read-contract.js";
import { validQuoteReadFields } from "./quote-read-contract.js";
import { validServiceReadFields } from "./service-read-contract.js";
import { exportReadResponse, READ_OUTPUT_BYTE_LIMIT } from "./read-export.js";
import { escapeDisplayJson } from "./display-json.js";
import { isUuid } from "./uuid.js";
import type { DeviceAuthorization } from "./oauth.js";
import { discoverOAuth, issuerOrigin, revokeRefreshToken } from "./oauth.js";
import { profileName, withProfileOperationLock, type ProfileOperationOutcome } from "./profile-store.js";
import { openLoopbackCallback } from "./loopback.js";
import { agentFailureExitCode, agentFailureMessage, isAgentFailure } from "./agent-error.js";

export type CliResult = Readonly<{ exitCode: number; message: string; stream: "stderr" | "stdout"; warnings?: readonly string[] }>;
export type CliIo = Readonly<{ error: (message: string) => void; log: (message: string) => void }>;

type CliStorage = Readonly<{
  withProfileLock?: <T>(profile: string, operation: () => Promise<T>) => Promise<ProfileOperationOutcome<T>>;
  readCredentials: (profile?: string) => Promise<import("./profile-store.js").CredentialCollection>;
  removeCredentials: (profile: string) => Promise<void>;
  saveCredentials: (profile: string, credentials: import("./profile-store.js").StoredCredentials) => Promise<void>;
}>;

type CliRuntime = Readonly<{
  readCommunications?: (input: Omit<Parameters<typeof readCommunications>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  readServiceHistory?: (input: Omit<Parameters<typeof readServiceHistory>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  readServicePayments?: (input: Omit<Parameters<typeof readServicePayments>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  getQuote?: (input: Omit<Parameters<typeof getQuote>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  getCatalogItem?: (input: Omit<Parameters<typeof getCatalogItem>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  listCatalog?: (input: Omit<Parameters<typeof listCatalog>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  listQuotes?: (input: Omit<Parameters<typeof listQuotes>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  getService?: (input: Omit<Parameters<typeof getService>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  listServices?: (input: Omit<Parameters<typeof listServices>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  upcomingBookings?: (input: Omit<Parameters<typeof upcomingBookings>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  bookingCapabilities?: (input: Omit<Parameters<typeof bookingCapabilities>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  readTaxReport?: (input: Omit<Parameters<typeof readTaxReport>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  readMarginReport?: (input: Omit<Parameters<typeof readMarginReport>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  readSalesReport?: (input: Omit<Parameters<typeof readSalesReport>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  readOperatingExpenseReport?: (input: Omit<Parameters<typeof readOperatingExpenseReport>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  writeExpense?: (input: Omit<Parameters<typeof writeExpense>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  readExpenseProposal?: typeof readExpenseProposal;
  getExpense?: (input: Omit<Parameters<typeof getExpense>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  listExpenses?: (input: Omit<Parameters<typeof listExpenses>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  getExpenseSchedule?: (input: Omit<Parameters<typeof getExpenseSchedule>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  listExpenseSchedules?: (input: Omit<Parameters<typeof listExpenseSchedules>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  receivedPaymentSummary?: (input: Omit<Parameters<typeof receivedPaymentSummary>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  getPayment?: (input: Omit<Parameters<typeof getAgentPayment>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  listPayments?: (input: Omit<Parameters<typeof listAgentPayments>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewPaymentReceived?: (input: Omit<Parameters<typeof previewPaymentReceived>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executePaymentReceived?: (input: Omit<Parameters<typeof executePaymentReceived>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  paymentReceivedStatus?: (input: Omit<Parameters<typeof paymentReceivedStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  exportReadResponse?: typeof exportReadResponse;
  previewCustomerUpdate?: (input: Omit<Parameters<typeof previewCustomerUpdate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeCustomerUpdate?: (input: Omit<Parameters<typeof executeCustomerUpdate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  customerUpdateStatus?: (input: Omit<Parameters<typeof customerUpdateStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewLeadUpdate?: (input: Omit<Parameters<typeof previewLeadUpdate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeLeadUpdate?: (input: Omit<Parameters<typeof executeLeadUpdate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  leadUpdateStatus?: (input: Omit<Parameters<typeof leadUpdateStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewCustomerCreate?: (input: Omit<Parameters<typeof previewCustomerCreate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeCustomerCreate?: (input: Omit<Parameters<typeof executeCustomerCreate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  customerCreateStatus?: (input: Omit<Parameters<typeof customerCreateStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewLeadCreate?: (input: Omit<Parameters<typeof previewLeadCreate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeLeadCreate?: (input: Omit<Parameters<typeof executeLeadCreate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  leadCreateStatus?: (input: Omit<Parameters<typeof leadCreateStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewLeadPromotion?: (input: Omit<Parameters<typeof previewLeadPromotion>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeLeadPromotion?: (input: Omit<Parameters<typeof executeLeadPromotion>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  leadPromotionStatus?: (input: Omit<Parameters<typeof leadPromotionStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewQuoteCreate?: (input: Omit<Parameters<typeof previewQuoteCreate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeQuoteCreate?: (input: Omit<Parameters<typeof executeQuoteCreate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  quoteCreateStatus?: (input: Omit<Parameters<typeof quoteCreateStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewQuoteUpdate?: (input: Omit<Parameters<typeof previewQuoteUpdate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeQuoteUpdate?: (input: Omit<Parameters<typeof executeQuoteUpdate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  quoteUpdateStatus?: (input: Omit<Parameters<typeof quoteUpdateStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewQuoteAccept?: (input: Omit<Parameters<typeof previewQuoteAccept>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeQuoteAccept?: (input: Omit<Parameters<typeof executeQuoteAccept>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  quoteAcceptStatus?: (input: Omit<Parameters<typeof quoteAcceptStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewQuoteDecline?: (input: Omit<Parameters<typeof previewQuoteDecline>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeQuoteDecline?: (input: Omit<Parameters<typeof executeQuoteDecline>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  quoteDeclineStatus?: (input: Omit<Parameters<typeof quoteDeclineStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewServiceCreate?: (input: Omit<Parameters<typeof previewServiceCreate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeServiceCreate?: (input: Omit<Parameters<typeof executeServiceCreate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  serviceCreateStatus?: (input: Omit<Parameters<typeof serviceCreateStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewServiceUpdate?: (input: Omit<Parameters<typeof previewServiceUpdate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeServiceUpdate?: (input: Omit<Parameters<typeof executeServiceUpdate>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  serviceUpdateStatus?: (input: Omit<Parameters<typeof serviceUpdateStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewServiceTransition?: (input: Omit<Parameters<typeof previewServiceTransition>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeServiceTransition?: (input: Omit<Parameters<typeof executeServiceTransition>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  serviceTransitionStatus?: (input: Omit<Parameters<typeof serviceTransitionStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewServiceDelivery?: (input: Omit<Parameters<typeof previewServiceDelivery>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeServiceDelivery?: (input: Omit<Parameters<typeof executeServiceDelivery>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  serviceDeliveryStatus?: (input: Omit<Parameters<typeof serviceDeliveryStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  previewServiceDeposit?: (input: Omit<Parameters<typeof previewServiceDeposit>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  executeServiceDeposit?: (input: Omit<Parameters<typeof executeServiceDeposit>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  serviceDepositStatus?: (input: Omit<Parameters<typeof serviceDepositStatus>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  readChanges?: typeof readChanges;
  readQuoteProposal?: typeof readQuoteProposal;
  readRecordProposal?: typeof readRecordProposal;
  readServiceProposal?: typeof readServiceProposal;
  readApprovalReceipt?: typeof readApprovalReceipt;
  checkIdentity?: (input: Readonly<{ credentials: import("./profile-store.js").StoredCredentials; persistCredentials: PersistCredentials; profile: import("./profile-store.js").Profile }>) => Promise<AgentResult>;
  getLead?: (input: Omit<Parameters<typeof getAgentLead>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  listLeads?: (input: Omit<Parameters<typeof listAgentLeads>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  getCustomer: (input: Omit<Parameters<typeof getAgentCustomer>[0], "fetcher" | "metadata" | "now">) => Promise<AgentResult>;
  listCustomers: (input: Readonly<{ credentials: import("./profile-store.js").StoredCredentials; options: CustomerListOptions; persistCredentials: PersistCredentials; profile: import("./profile-store.js").Profile }>) => Promise<AgentResult>;
  loginBrowser: (input: Readonly<{ issuer: string; scope: string }>) => ReturnType<typeof loginWithBrowser>;
  loginDevice: (input: Parameters<typeof loginWithDevice>[0], onVerification: (device: DeviceAuthorization) => void) => ReturnType<typeof loginWithDevice>;
  revoke: (input: Readonly<{ credentials: import("./profile-store.js").StoredCredentials; profile: import("./profile-store.js").Profile }>) => Promise<void>;
}>;

const storage: CliStorage = {
  withProfileLock: withProfileOperationLock,
  readCredentials: credentialStore.read,
  removeCredentials: credentialStore.remove,
  saveCredentials: credentialStore.save,
};

const runtime: CliRuntime = {
  readCommunications: async (input) => readCommunications({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  readServiceHistory: async (input) => readServiceHistory({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  readServicePayments: async (input) => readServicePayments({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  getQuote: async (input) => getQuote({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  getCatalogItem: async (input) => getCatalogItem({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  listCatalog: async (input) => listCatalog({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  listQuotes: async (input) => listQuotes({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  getService: async (input) => getService({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  listServices: async (input) => listServices({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  upcomingBookings: async (input) => upcomingBookings({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  bookingCapabilities: async (input) => bookingCapabilities({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  readTaxReport: async (input) => readTaxReport({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  readMarginReport: async (input) => readMarginReport({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  readSalesReport: async (input) => readSalesReport({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  readOperatingExpenseReport: async (input) => readOperatingExpenseReport({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  writeExpense: async (input) => writeExpense({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  readExpenseProposal,
  getExpense: async (input) => getExpense({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  listExpenses: async (input) => listExpenses({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  getExpenseSchedule: async (input) => getExpenseSchedule({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  listExpenseSchedules: async (input) => listExpenseSchedules({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  receivedPaymentSummary: async (input) => receivedPaymentSummary({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  getPayment: async (input) => getAgentPayment({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  listPayments: async (input) => listAgentPayments({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewPaymentReceived: async (input) => previewPaymentReceived({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executePaymentReceived: async (input) => executePaymentReceived({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  paymentReceivedStatus: async (input) => paymentReceivedStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  getLead: async (input) => getAgentLead({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  listLeads: async (input) => listAgentLeads({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  readChanges,
  readQuoteProposal,
  readRecordProposal,
  readServiceProposal,
  readApprovalReceipt,
  previewCustomerUpdate: async (input) => previewCustomerUpdate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeCustomerUpdate: async (input) => executeCustomerUpdate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  customerUpdateStatus: async (input) => customerUpdateStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewLeadUpdate: async (input) => previewLeadUpdate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeLeadUpdate: async (input) => executeLeadUpdate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  leadUpdateStatus: async (input) => leadUpdateStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewCustomerCreate: async (input) => previewCustomerCreate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeCustomerCreate: async (input) => executeCustomerCreate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  customerCreateStatus: async (input) => customerCreateStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewLeadCreate: async (input) => previewLeadCreate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeLeadCreate: async (input) => executeLeadCreate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  leadCreateStatus: async (input) => leadCreateStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewLeadPromotion: async (input) => previewLeadPromotion({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeLeadPromotion: async (input) => executeLeadPromotion({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  leadPromotionStatus: async (input) => leadPromotionStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewQuoteCreate: async (input) => previewQuoteCreate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeQuoteCreate: async (input) => executeQuoteCreate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  quoteCreateStatus: async (input) => quoteCreateStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewQuoteUpdate: async (input) => previewQuoteUpdate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeQuoteUpdate: async (input) => executeQuoteUpdate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  quoteUpdateStatus: async (input) => quoteUpdateStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewQuoteAccept: async (input) => previewQuoteAccept({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeQuoteAccept: async (input) => executeQuoteAccept({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  quoteAcceptStatus: async (input) => quoteAcceptStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewQuoteDecline: async (input) => previewQuoteDecline({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeQuoteDecline: async (input) => executeQuoteDecline({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  quoteDeclineStatus: async (input) => quoteDeclineStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewServiceCreate: async (input) => previewServiceCreate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeServiceCreate: async (input) => executeServiceCreate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  serviceCreateStatus: async (input) => serviceCreateStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewServiceUpdate: async (input) => previewServiceUpdate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeServiceUpdate: async (input) => executeServiceUpdate({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  serviceUpdateStatus: async (input) => serviceUpdateStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewServiceTransition: async (input) => previewServiceTransition({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeServiceTransition: async (input) => executeServiceTransition({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  serviceTransitionStatus: async (input) => serviceTransitionStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewServiceDelivery: async (input) => previewServiceDelivery({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeServiceDelivery: async (input) => executeServiceDelivery({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  serviceDeliveryStatus: async (input) => serviceDeliveryStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  previewServiceDeposit: async (input) => previewServiceDeposit({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  executeServiceDeposit: async (input) => executeServiceDeposit({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  serviceDepositStatus: async (input) => serviceDepositStatus({ ...input, fetcher: fetch, now: Date.now, metadata: () => discoverOAuth(new URL(input.profile.issuer), fetch) }),
  checkIdentity: async (input) => {
    const metadata = (): ReturnType<typeof discoverOAuth> => discoverOAuth(new URL(input.profile.issuer), fetch);
    return checkIdentity({ ...input, fetcher: fetch, metadata, now: Date.now });
  },
  getCustomer: async (input) => {
    const metadata = (): ReturnType<typeof discoverOAuth> => discoverOAuth(new URL(input.profile.issuer), fetch);
    return getAgentCustomer({ ...input, fetcher: fetch, metadata, now: Date.now });
  },
  listCustomers: async (input) => {
    const metadata = (): ReturnType<typeof discoverOAuth> => discoverOAuth(new URL(input.profile.issuer), fetch);
    return listAgentCustomers({ ...input, fetcher: fetch, metadata, now: Date.now });
  },
  loginBrowser: (input) => loginWithBrowser(input, { fetcher: fetch, launchBrowser, now: Date.now, openCallback: openLoopbackCallback }),
  loginDevice: (input, onVerification) => loginWithDevice(input, { fetcher: fetch, now: Date.now, onVerification }),
  revoke: async (input) => {
    const metadata = await discoverOAuth(new URL(input.profile.issuer), fetch);
    await revokeRefreshToken({ clientId: input.profile.clientId, fetcher: fetch, metadata, refreshToken: input.credentials.refreshToken });
  },
};

const helpMessage = [
  "Usage: bizyeet auth <login|status|check|logout> [--profile <name>]",
  "       auth status inspects local credentials; auth check verifies current server access.",
  "       bizyeet customers list [--limit <1-100>] [--cursor <opaque>] [--search <text>] [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet customers get <opaque-id> [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet leads list [--limit <1-100>] [--cursor <opaque>] [--search <text>] [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet leads get <opaque-id> [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet services list [--limit <1-100>] [--cursor <opaque>] [--search <text>] [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet services get <opaque-id> [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet services history <opaque-id> [--limit <1-100>] [--cursor <opaque>] [--profile <name>] [--export]",
  "       bizyeet services payments <opaque-id> [--limit <1-100>] [--cursor <opaque>] [--fields <name,...>] [--status <sent|received>] [--date-field <field>] [--start <UTC>] [--end <UTC>] [--sort <field>] [--dir <asc|desc>] [--profile <name>] [--export]",
  "       bizyeet quotes list [--limit <1-100>] [--cursor <opaque>] [--search <text>] [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet quotes get <opaque-id> [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet catalog list [--limit <1-100>] [--cursor <opaque>] [--search <text>] [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet catalog get <opaque-id> [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet payments list [--limit <1-100>] [--cursor <opaque>] [--search <text>] [--fields <name,...>] [--status <sent|received>] [--date-field <field>] [--start <UTC>] [--end <UTC>] [--sort <field>] [--dir <asc|desc>] [--profile <name>] [--export]",
  "       bizyeet payments get <opaque-id> [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet payments mark-received preview <opaque-payment-id> [--profile <name>]",
  "       bizyeet payments mark-received execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet payments mark-received status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet expenses list [--limit <1-100>] [--cursor <opaque>] [--search <text>] [--fields <name,...>] [--status <due|paid|skipped>] [--category <name>] [--currency <ISO>] [--start <YYYY-MM-DD>] [--end <YYYY-MM-DD>] [--sort <field>] [--dir <asc|desc>] [--profile <name>] [--export]",
  "       bizyeet expenses get <opaque-id> [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet expenses create preview --input-stdin [--profile <name>]",
  "       bizyeet expenses update preview <opaque-id> --input-stdin [--profile <name>]",
  "       bizyeet expenses create|update execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet expenses create|update status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet expenses schedules list [--limit <1-100>] [--cursor <opaque>] [--search <text>] [--fields <name,...>] [--category <name>] [--currency <ISO>] [--frequency <daily|weekly|monthly|quarterly|yearly>] [--active <0|1>] [--sort <field>] [--dir <asc|desc>] [--profile <name>] [--export]",
  "       bizyeet expenses schedules get <opaque-id> [--fields <name,...>] [--profile <name>] [--export]",
  "       bizyeet bookings upcoming [--hours <1-720>] [--profile <name>] [--export]",
  "       bizyeet bookings capabilities [--profile <name>] [--export]",
  "       bizyeet <customers|leads|quotes|services|payments> communications <opaque-id> [--page <1-10000>] [--limit <10|20|50>] [--profile <name>] [--export]",
  "Read commands accept --export for a private local JSON file; responses above 32 KiB export automatically. No output-path argument or automatic pagination is supported.",
  "       bizyeet customers update preview <opaque-id> --input-stdin [--profile <name>]",
  "       bizyeet customers update execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet customers update status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet customers create preview --input-stdin [--profile <name>]",
  "       bizyeet customers create execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet customers create status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet leads update preview <opaque-id> --input-stdin [--profile <name>]",
  "       bizyeet leads update execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet leads update status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet leads create preview --input-stdin [--profile <name>]",
  "       bizyeet leads create execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet leads create status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet leads promote preview <opaque-lead-id> [--profile <name>]",
  "       bizyeet leads promote execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet leads promote status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet quotes create preview --input-stdin [--profile <name>]",
  "       bizyeet quotes create execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet quotes create status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet quotes update preview <opaque-quote-id> --input-stdin [--profile <name>]",
  "       bizyeet quotes update execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet quotes update status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet quotes accept preview <opaque-quote-id> [--profile <name>]",
  "       bizyeet quotes accept execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet quotes accept status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet quotes decline preview <opaque-quote-id> [--profile <name>]",
  "       bizyeet quotes decline execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet quotes decline status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet services create preview --input-stdin [--profile <name>]",
  "       bizyeet services create execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet services create status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet services update preview <service-id> --input-stdin [--profile <name>]",
  "       bizyeet services update execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet services update status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet services transition preview <service-id> --status <backlog|in_progress|executed|cancelled> [--profile <name>]",
  "       bizyeet services transition execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet services transition status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet services deliver preview <service-id> [--profile <name>]",
  "       bizyeet services deliver execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet services deliver status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "       bizyeet services deposit preview <service-id> --input-stdin [--profile <name>]",
  "       bizyeet services deposit execute <preview-id> --idempotency-key <uuid> [--receipt-stdin] [--profile <name>]",
  "       bizyeet services deposit status <preview-id> --idempotency-key <uuid> [--profile <name>]",
  "Quote acceptance can create a service, promote a lead, and trigger configured email; only the signed-in dashboard can approve it.",
  "Quote decline changes only the quote lifecycle; it creates no service, payment, or customer communication and requires dashboard approval.",
  "Service creation may send configured email or a calendar invite; inspect the dashboard preview before approval.",
  "Preview reads a bounded JSON changes object from stdin; review its approval_path in your signed-in dashboard.",
  "Execution prompts for a hidden approval receipt. Harnesses use a private pipe with --receipt-stdin; never put receipts in commands, shell history or chat.",
  "Generate and retain one UUID idempotency key for this execution. Never replace it to recover an uncertain outcome.",
  "       bizyeet payments received-summary [--range <today|month|last_month|ytd|custom>] [--start-date <YYYY-MM-DD>] [--end-date <YYYY-MM-DD>] [--profile <name>] [--export]",
  "Summary custom dates are inclusive in the tenant timezone; currency groups are never combined. This is gross collected receipts, not net revenue.",
  "       bizyeet reports taxes [--range <today|7d|30d|month|last_month|ytd|custom>] [--start-date <YYYY-MM-DD>] [--end-date <YYYY-MM-DD>] [--authority <code>] [--province <code>] [--currency <code>] [--entry-type <collected|reversal|adjustment>] [--page <number>] [--limit <1-100>] [--fields <csv>] [--profile <name>] [--export]",
  "       bizyeet reports margin [--kind <completed_services|active_services|sent_quotes>] [--range <today|7d|30d|month|last_month|ytd|custom>] [--start-date <YYYY-MM-DD>] [--end-date <YYYY-MM-DD>] [--page <number>] [--limit <1-50>] [--fields <csv>] [--profile <name>] [--export]",
  "       bizyeet reports sales [--mode <cohort|activity>] [--start-date <YYYY-MM-DD>] [--end-date <YYYY-MM-DD>] [--currency <ISO>] [--dir <asc|desc>] [--limit <1-100>] [--cursor <opaque>] [--profile <name>] [--export]",
  "       bizyeet reports operating-expenses [--range <today|7d|30d|month|last_month|ytd|custom>] [--start-date <YYYY-MM-DD>] [--end-date <YYYY-MM-DD>] [--currency <code>] [--category <code>] [--page <number>] [--limit <1-100>] [--view <margin|expenses_only>] [--profile <name>] [--export]",
  "Tax reports require reports.read and tenant-admin access. Month is month-to-date; totals remain in separate currencies and are not filing-ready.",
  "Margin reports require reports.read and tenant-admin access. Missing costs are not zero; totals remain in separate currencies.",
  "       bizyeet --version",
  "       bizyeet diagnostics (local runtime and manual-update guidance; no network or credentials)",
  "Authentication uses OAuth with PKCE or Device Authorization; API keys, personal access tokens, and passwords are not accepted.",
  "All command output is structured JSON. OAuth token material is never printed.",
  "Headless POSIX operators may explicitly select BIZYEET_CREDENTIAL_STORE=file; use a dedicated profile and trusted private config directory. Default auto mode never downgrades denied native access.",
  "JSON is the default; an explicit --json may precede the command or follow its arguments.",
].join("\n");

const packageVersion = (): string => {
  const packageMetadata: unknown = createRequire(import.meta.url)("../../package.json");
  if (typeof packageMetadata !== "object" || packageMetadata === null || typeof (packageMetadata as Record<string, unknown>).version !== "string") throw new Error("The installed package version is invalid.");
  return (packageMetadata as Record<string, unknown>).version as string;
};

const diagnostics = (): Readonly<Record<string, unknown>> => ({
  version: packageVersion(),
  runtime: { name: "node", version: process.versions.node, platform: process.platform, architecture: process.arch, required: ">=24", supported: Number(process.versions.node.split(".")[0]) >= 24 },
  authentication: { checked: false, next_step: "bizyeet auth check" },
  update: { checked: false, automatic: false, releases_url: "https://github.com/danielcg-net/bizyeet-ai-tools/releases", guidance: "Review the official release notes and installation instructions before updating. This command does not determine the latest release or install anything." },
});

const envelope = (data: Readonly<Record<string, unknown>>): string => escapeDisplayJson(JSON.stringify({
  data,
  meta: { contract_version: "v1", request_id: crypto.randomUUID() },
}));

const errorEnvelope = (code: string, message: string): string => escapeDisplayJson(JSON.stringify({
  error: { code, details: {}, message, request_id: crypto.randomUUID(), retryable: false },
}));

const result = (exitCode: number, message: string, stream: CliResult["stream"]): CliResult => ({ exitCode, message, stream });
const output = (data: Readonly<Record<string, unknown>>): CliResult => result(0, envelope(data), "stdout");
const invalidInput = (message: string): CliResult => result(2, errorEnvelope("invalid_request", message), "stderr");
const authenticationRequired = (): CliResult => result(3, errorEnvelope("authentication_required", "Run auth login before using this profile."), "stderr");

const profileInputMessages = new Set([
  "XDG_CONFIG_HOME must be a nonempty absolute directory.",
  "BIZYEET_CREDENTIAL_STORE must be auto or file.",
  "Use --profile once with a valid profile name.", "Profile names use lowercase letters, digits, and hyphens only.",
]);
const safeValidationMessages = new Set([
  "Payment summary options are invalid.",
  ...["--range", "--start-date", "--end-date"].map((option) => `Use ${option} once with a value.`),
  ...profileInputMessages,
  "OAuth registration did not assign exactly the requested scopes. Contact your tenant administrator before retrying.",
  "OAuth registration does not permit secretless login with the selected flow and refresh tokens. Contact your tenant administrator before retrying.",
  "Windows OAuth credentials require the native credential manager; plaintext fallback is unavailable.",
  "Write input is invalid, oversized, cancelled or expired.",
  "Preview changes require piped JSON with --input-stdin.",
  "Quote preview requires piped JSON with --input-stdin.",
  "Record preview requires piped JSON with --input-stdin.",
  "Expense preview requires piped JSON with --input-stdin.",
  "Use hidden terminal entry, or --receipt-stdin with a pipe.",
  "--limit must be an integer from 1 to 100.", "Cursor is invalid.", "Customer ID is invalid.", "Lead ID is invalid.",
  CRM_SEARCH_LIMIT_MESSAGE, "Requested fields are invalid.",
  "Stored BizYeet credentials are invalid.", "Credential fallback file permissions are unsafe; expected mode 0600.",
  "Credential fallback file permissions are unsafe; expected an owner-only regular file with mode 0600.",
  "Credential fallback directory is unsafe; expected an owner-only directory with mode 0700.",
  "Credential fallback file must not be a symbolic link.",
  "customers list accepts --cursor, --fields, --limit, --profile, --search, and --export only.",
  "leads list accepts --cursor, --fields, --limit, --profile, --search, and --export only.",
  "Payment read options are invalid.",
  "Payment ID is invalid.",
  "Service ID is invalid.", "Service fields are invalid.",
  "Quote ID is invalid.", "Quote fields are invalid.",
  "Catalog ID is invalid.", "Catalog read options are invalid.",
  "Quote read options are invalid.", "Service read options are invalid.",
  "catalog list accepts --cursor, --fields, --limit, --profile, --search, and --export only.",
  "quotes list accepts --cursor, --fields, --limit, --profile, --search, and --export only.",
  "services list accepts --cursor, --fields, --limit, --profile, --search, and --export only.",
  "Unsupported payment list option.",
  "customers get requires one opaque ID and optional --profile.",
  ...["--cursor", "--fields", "--limit", "--profile", "--search", "--issuer", "--scope", "--idempotency-key", "--status", "--date-field", "--start", "--end", "--sort", "--dir"].map((option) => `Use ${option} once with a value.`),
]);
const safeLocalMessage = (error: unknown, fallback: string): string =>
  error instanceof Error && safeValidationMessages.has(error.message) ? error.message : fallback;

const profileFailure = (error: unknown, fallback: string): CliResult =>
  error instanceof Error && profileInputMessages.has(error.message) ? invalidInput(error.message)
    : result(1, errorEnvelope("internal_error", safeLocalMessage(error, fallback)), "stderr");

const valuesFor = (args: readonly string[], option: string): readonly string[] =>
  args.flatMap((argument, index) => argument === option ? [args[index + 1] ?? ""]
    : argument.startsWith(`${option}=`) ? [argument.slice(option.length + 1)] : []);

const profileFrom = (args: readonly string[]): string => {
  const profiles = valuesFor(args, "--profile");
  if (profiles.length > 1 || profiles.some((value) => !value)) throw new Error("Use --profile once with a valid profile name.");
  return profileName(profiles[0]);
};

const hasOnlyOptions = (args: readonly string[], valueOptions: readonly string[], flagOptions: readonly string[] = []): boolean =>
  args.every((argument, index) =>
    valueOptions.includes(args[index - 1] ?? "")
      ? !argument.startsWith("--")
      : valueOptions.includes(argument) || valueOptions.some((option) => argument.startsWith(`${option}=`)) || flagOptions.includes(argument),
  );

const status = async (args: readonly string[], dependencies: CliStorage): Promise<CliResult> => {
  if (!hasOnlyOptions(args, ["--profile"])) return invalidInput("auth status accepts only --profile.");
  try {
    const profile = profileFrom(args);
    const credentials = await dependencies.readCredentials(profile);
    const current = credentials[profile];
    const configured = current?.profile;
    if (!configured) return authenticationRequired();
    return output({
      authenticated: new Date(current.expiresAt).getTime() > Date.now(),
      verification: "local_only",
      expires_at: current.expiresAt,
      issuer: configured.issuer,
      profile,
      scope: current.scope,
    });
  } catch (error) {
    return profileFailure(error, "Could not read this profile. Check credential storage and configuration.");
  }
};

const logout = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  if (!hasOnlyOptions(args, ["--profile"])) return invalidInput("auth logout accepts only --profile.");
  try {
    const name = profileFrom(args);
    const credentials = await dependencies.readCredentials(name);
    const current = credentials[name];
    const profile = current?.profile;
    const remoteRevoked = Boolean(profile && current.refreshToken);
    if (profile && current.refreshToken) {
      try {
        await execution.revoke({ credentials: current, profile });
      } catch {
        return result(1, errorEnvelope("request_unavailable", "Could not confirm server revocation. Credentials were retained; retry auth logout when the service is available."), "stderr");
      }
    }
    await dependencies.removeCredentials(name);
    return output({ logged_out: true, profile: name, revocation: remoteRevoked ? "confirmed" : "local_only" });
  } catch (error) {
    return profileFailure(error, "Could not clear this profile. Check credential storage and configuration.");
  }
};

const oneOption = (args: readonly string[], option: string, fallback?: string): string => {
  const values = valuesFor(args, option);
  if (values.length > 1 || values.some((value) => !value)) throw new Error(`Use ${option} once with a value.`);
  return values[0] ?? fallback ?? "";
};

const loginOptions = (args: readonly string[]): Readonly<{ name: string; issuer: string; scope: string }> | CliResult => {
  try {
    const name = profileFrom(args);
    const issuer = oneOption(args, "--issuer");
    const scope = canonicalRegistrationScope(oneOption(args, "--scope", "customers.read"));
    // RFC 6749 section 3.3: scope-token *(SP scope-token), no quote/backslash.
    if (scope === null) return invalidInput("Use at most 1024 ASCII characters of nonempty OAuth scope tokens separated by one space, without quotes or backslashes.");
    if (!issuer) return invalidInput("auth login requires --issuer.");
    return { name, issuer: issuerOrigin(issuer).origin, scope };
  } catch (error) {
    return invalidInput(safeLocalMessage(error, "Use a valid HTTPS issuer origin and login options."));
  }
};

const login = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime, onVerification: (device: DeviceAuthorization) => void): Promise<CliResult> => {
  if (!hasOnlyOptions(args, ["--issuer", "--profile", "--scope"], ["--device"])) return invalidInput("auth login accepts --device, --issuer, --profile, and --scope only.");
  const parsed = loginOptions(args);
  if ("exitCode" in parsed) return parsed;
  const { name: profileNameValue, issuer, scope } = parsed;
  try {
    const credentials = await dependencies.readCredentials(profileNameValue);
    const previousCredentials = credentials[profileNameValue];
    const previousProfile = previousCredentials?.profile;
    const existingClientId = previousProfile?.issuer === issuer && previousProfile.deviceGrantVerified === true
      && previousProfile.deviceRegistrationVersion === 2 && canonicalRegistrationScope(previousProfile.registeredScope) === scope
      ? previousProfile.clientId : undefined;
    if (previousCredentials?.refreshToken) {
      if (!previousProfile) return result(3, errorEnvelope("authentication_required", "This legacy profile has no bound issuer. Revoke its access in dashboard settings and run auth logout before replacing it."), "stderr");
      try {
        await execution.revoke({ credentials: previousCredentials, profile: previousProfile });
      } catch {
        return result(1, errorEnvelope("request_unavailable", "Could not retire the previous grant. Credentials were retained and no new login started; retry when the service is available."), "stderr");
      }
    }
    const completed = args.includes("--device")
      ? await execution.loginDevice({ ...(existingClientId ? { clientId: existingClientId, deviceRegistrationVersion: 2, registeredScope: scope } : {}), issuer, scope }, onVerification)
      : await execution.loginBrowser({ issuer, scope });
    try {
      await dependencies.saveCredentials(profileNameValue, { ...completed.credentials, profile: completed.profile });
    } catch (error) {
      if (isUncertainCredentialPersistence(error)) return result(1, errorEnvelope("internal_error", uncertainCredentialPersistenceError().message), "stderr");
      if (isCommittedCredentialCleanupFailure(error)) return result(1, errorEnvelope("internal_error",
        "Credentials were saved and access was retained, but credential storage cleanup failed. Check storage and abandoned locks before retrying."), "stderr");
      try {
        await execution.revoke({ credentials: completed.credentials, profile: completed.profile });
      } catch {
        return result(3, errorEnvelope("authentication_required", "Credential persistence failed and the new grant could not be revoked. Revoke the new connection in dashboard settings before retrying login."), "stderr");
      }
      return result(3, errorEnvelope("authentication_required", "Credential persistence failed. The new grant was revoked; check credential storage before retrying login."), "stderr");
    }
    return output({ authenticated: true, expires_at: completed.credentials.expiresAt, issuer: completed.profile.issuer, profile: profileNameValue, scope: completed.credentials.scope });
  } catch (error) {
    return result(3, errorEnvelope("authentication_required", safeLocalMessage(error, "OAuth login failed. Check the issuer, approval status and credential storage, then try again.")), "stderr");
  }
};

const unsupportedCommand = (command: string): CliResult =>
  result(2, errorEnvelope("invalid_request", `Unsupported command: ${command}. Run bizyeet --help.`), "stderr");

const authenticatedProfile = async (args: readonly string[], dependencies: CliStorage): Promise<Readonly<{ credentials: import("./profile-store.js").StoredCredentials; name: string; profile: import("./profile-store.js").Profile }> | CliResult> => {
  const name = profileFrom(args);
  const credentials = await dependencies.readCredentials(name);
  const current = credentials[name];
  const profile = current?.profile;
  return profile ? { credentials: current, name, profile } : authenticationRequired();
};

const checkAuthentication = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  if (!hasOnlyOptions(args, ["--profile"])) return invalidInput("auth check accepts only --profile.");
  try {
    const selected = await authenticatedProfile(args, dependencies);
    if ("exitCode" in selected) return selected;
    if (!execution.checkIdentity) throw new Error("Identity diagnostic is unavailable.");
    return resourceOutput(await execution.checkIdentity({ credentials: selected.credentials, profile: selected.profile,
      persistCredentials: (credentials) => dependencies.saveCredentials(selected.name, credentials),
    }));
  } catch (error) {
    return requestFailure(error);
  }
};

const requestFailure = (error: unknown): CliResult => {
  const failure = error instanceof Error ? error.cause : error;
  if (isAgentFailure(failure)) return result(agentFailureExitCode(failure), JSON.stringify({ error: {
    code: failure.code === "authorization_required" ? "authentication_required" : failure.code,
    message: agentFailureMessage(failure), request_id: failure.requestId, retryable: failure.retryable,
    details: failure.retryAfterSeconds === undefined ? {} : { retry_after_seconds: failure.retryAfterSeconds },
  } }), "stderr");
  const message = error instanceof Error ? error.message : "The agent request failed.";
  if (Object.values(refreshPersistenceMessages).some((value) => value === message)) return result(1, errorEnvelope("internal_error", message), "stderr");
  if (safeValidationMessages.has(message)) return invalidInput(message);
  if (message.includes("session expired") || message.includes("auth login") || message.includes("OAuth refresh")) return authenticationRequired();
  if (message.includes("authorization_denied")) return result(4, errorEnvelope("authorization_denied", "You do not have permission for this operation."), "stderr");
  if (message.includes("not_found") || message.includes("conflict")) return result(6, errorEnvelope("not_found", "The requested resource is unavailable."), "stderr");
  if (message.includes("rate_limited")) return result(7, errorEnvelope("rate_limited", "The service is temporarily rate limited."), "stderr");
  return result(1, errorEnvelope("internal_error", "The agent service could not complete this request."), "stderr");
};

const resourceOutput = (outcome: AgentResult): CliResult => result(0, escapeDisplayJson(JSON.stringify(outcome.response)), "stdout");

const readOutput = async (outcome: AgentResult, explicit: boolean, execution: CliRuntime): Promise<CliResult> => {
  const serialized = JSON.stringify(outcome.response);
  const printable = escapeDisplayJson(serialized);
  if (!explicit && Buffer.byteLength(printable, "utf8") <= READ_OUTPUT_BYTE_LIMIT) return result(0, printable, "stdout");
  try {
    const exported = await (execution.exportReadResponse ?? exportReadResponse)(serialized);
    const response = outcome.response;
    const meta: unknown = typeof response === "object" && response !== null && "meta" in response ? response.meta : undefined;
    const cursor = typeof meta === "object" && meta !== null && "next_cursor" in meta ? meta.next_cursor : undefined;
    return output({ exported: true, path: exported.path, bytes: exported.bytes,
      ...(typeof cursor === "string" ? { next_cursor: cursor } : {}) });
  } catch {
    return result(1, errorEnvelope("internal_error", "Read export failed. No response data was printed. Inspect private export directories for incomplete files and check local storage protection before retrying."), "stderr");
  }
};

const crmListOptions = (resource: "customers" | "leads" | "payments" | "services" | "quotes" | "catalog", args: readonly string[]): PaymentListOptions => {
  if (!hasOnlyOptions(args, ["--cursor", "--fields", "--limit", "--profile", "--search", ...(resource === "payments" ? ["--status", "--date-field", "--start", "--end", "--sort", "--dir"] : [])], ["--export"])) throw new Error(resource === "payments" ? "Unsupported payment list option." : `${resource} list accepts --cursor, --fields, --limit, --profile, --search, and --export only.`);
  const rawLimit = oneOption(args, "--limit", "25");
  const fields = oneOption(args, "--fields", "").split(",").filter(Boolean);
  const options = {
    ...(oneOption(args, "--cursor", "") ? { cursor: oneOption(args, "--cursor", "") } : {}),
    ...(fields.length ? { fields } : {}),
    limit: Number(rawLimit),
    ...(oneOption(args, "--search", "") ? { search: oneOption(args, "--search", "") } : {}),
  };
  if (resource !== "payments") return options;
  const status = oneOption(args, "--status", "");
  const dateField = oneOption(args, "--date-field", "");
  const start = oneOption(args, "--start", "");
  const end = oneOption(args, "--end", "");
  const sort = oneOption(args, "--sort", "");
  const dir = oneOption(args, "--dir", "");
  const payment = { ...options,
    ...(status ? { status } : {}),
    ...(dateField ? { date_field: dateField } : {}),
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
    ...(sort ? { sort } : {}),
    ...(dir ? { dir } : {}),
  };
  if (!validPaymentQuery(payment)) throw new Error("Payment read options are invalid.");
  return payment;
};

const beforeSeparator = (args: readonly string[]): readonly string[] =>
  args.includes("--") ? args.slice(0, args.indexOf("--")) : args;

const resourceTarget = (args: readonly string[], valueOptions: readonly string[], flags: readonly string[] = [],
  validateId: (value: string) => boolean = validResourceId): Readonly<{ id: string; options: readonly string[] }> | undefined => {
  const separator = args.indexOf("--");
  const positional = separator < 0
    ? args.findIndex((argument, index) => !argument.startsWith("--") && !valueOptions.includes(args[index - 1] ?? ""))
    : separator + 1;
  const id = args[positional];
  const options = separator < 0 ? args.filter((_argument, index) => index !== positional) : args.slice(0, separator);
  if (id === undefined || (separator >= 0 && positional !== args.length - 1)
    || !validateId(id) || !hasOnlyOptions(options, valueOptions, flags)) return undefined;
  return { id, options };
};

const expenseWrite = async (operation: ExpenseWriteOperation, args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [phase, ...options] = args;
  if (phase !== "preview" && phase !== "execute" && phase !== "status") return invalidInput(`Use expenses ${operation} preview, execute, or status.`);
  const preview = phase === "preview";
  const create = preview && operation === "create";
  const valueFlags = preview ? ["--profile"] : ["--profile", "--idempotency-key"];
  const inputFlags = preview ? ["--input-stdin"] : phase === "execute" ? ["--receipt-stdin"] : [];
  const target = create ? undefined : resourceTarget(options, valueFlags, inputFlags);
  const commandOptions = target?.options ?? options;
  if ((!create && !target) || !hasOnlyOptions(commandOptions, valueFlags, inputFlags)
    || inputFlags.some((flag) => commandOptions.filter((value) => value === flag).length > 1)
    || (preview && !commandOptions.includes("--input-stdin"))) {
    return invalidInput(preview ? "Expense preview requires piped JSON with --input-stdin."
      : "Expense execution and status require a preview UUID and --idempotency-key UUID.");
  }
  try {
    const key = preview ? "" : oneOption(commandOptions, "--idempotency-key", "");
    if (!preview && (!isUuid(target?.id) || !isUuid(key))) return invalidInput("Expense execution and status require a preview UUID and --idempotency-key UUID.");
    const fields = preview ? await execution.readExpenseProposal?.(operation) : undefined;
    if (preview && !validExpenseWriteFields(fields, operation)) return invalidInput("Write input is invalid, oversized, cancelled or expired.");
    const selected = await authenticatedProfile(commandOptions, dependencies);
    if ("exitCode" in selected) return selected;
    if (!execution.writeExpense || (phase === "execute" && !execution.readApprovalReceipt)) throw new Error("Expense write runtime unavailable");
    const session = { credentials: selected.credentials, profile: selected.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(selected.name, credentials) };
    const identity = { preview_id: target?.id ?? "", idempotency_key: key };
    const invocation: ExpenseWriteInvocation = phase === "preview"
      ? { operation, phase, input: create ? { record: fields ?? {} } : { resource_id: target?.id ?? "", changes: fields ?? {} } }
      : phase === "status" ? { operation, phase, input: identity }
        : { operation, phase, input: { ...identity,
          approval_receipt: await execution.readApprovalReceipt?.(commandOptions.includes("--receipt-stdin")) ?? "" } };
    return resourceOutput(await execution.writeExpense({ ...session, command: invocation }));
  } catch (error) { return requestFailure(error); }
};

const expenseRead = async (input: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [command, ...rawOptions] = input;
  const resource = "expenses";
  if (command !== "list" && command !== "get") return unsupportedCommand(`${resource} ${command ?? ""}`.trim());
  try {
    const target = command === "get" ? resourceTarget(rawOptions, ["--profile", "--fields"], ["--export"]) : undefined;
    if (command === "get" && !target) return invalidInput(`${resource} get requires one opaque ID.`);
    const args = target?.options ?? rawOptions;
    const filters = Object.freeze(["cursor", "search", "sort", "dir", "category", "currency", "status", "start", "end"]);
    const valueOptions = ["--profile", "--fields", ...(command === "list" ? ["--limit", ...filters.map((key) => `--${key}`)] : [])];
    if (!hasOnlyOptions(args, valueOptions, ["--export"])
      || valueOptions.some((key) => valuesFor(args, key).length > 1 || valuesFor(args, key).some((value) => !value))
      || args.filter((arg) => arg === "--export").length > 1) return invalidInput("Expense read options are invalid.");
    const fields = valuesFor(args, "--fields").length > 0 ? { fields: oneOption(args, "--fields", "").split(",") } : {};
    const options = command === "get" ? fields : { ...fields, page_size: Number(oneOption(args, "--limit", "25")),
      ...Object.fromEntries(filters.filter((key) => valuesFor(args, `--${key}`).length > 0).map((key) => [key.replaceAll("-", "_"), oneOption(args, `--${key}`, "")])),
    };
    if (!validExpenseListOptions(options)) return invalidInput("Expense read options are invalid.");
    const authenticated = await authenticatedProfile(args, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    const session = { credentials: authenticated.credentials, profile: authenticated.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(authenticated.name, credentials) };
    if (command === "list" && execution.listExpenses) return await readOutput(await execution.listExpenses({ ...session, options }), args.includes("--export"), execution);
    if (target && execution.getExpense) return await readOutput(await execution.getExpense({ ...session, resourceId: target.id, options }), args.includes("--export"), execution);
    return unsupportedCommand(`${resource} ${command}`);
  } catch (error) { return requestFailure(error); }
};

const expenseScheduleRead = async (input: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [command, ...rawOptions] = input;
  if (command !== "list" && command !== "get") return unsupportedCommand(`expenses schedules ${command ?? ""}`.trim());
  try {
    const target = command === "get" ? resourceTarget(rawOptions, ["--profile", "--fields"], ["--export"]) : undefined;
    if (command === "get" && !target) return invalidInput("expenses schedules get requires one opaque ID.");
    const args = target?.options ?? rawOptions;
    const filters = Object.freeze(["cursor", "search", "sort", "dir", "category", "currency", "frequency", "active"]);
    const valueOptions = ["--profile", "--fields", ...(command === "list" ? ["--limit", ...filters.map((key) => `--${key}`)] : [])];
    if (!hasOnlyOptions(args, valueOptions, ["--export"])
      || valueOptions.some((key) => valuesFor(args, key).length > 1 || valuesFor(args, key).some((value) => !value))
      || args.filter((arg) => arg === "--export").length > 1) return invalidInput("Expense schedule read options are invalid.");
    const fields = valuesFor(args, "--fields").length > 0 ? { fields: oneOption(args, "--fields", "").split(",") } : {};
    const options = command === "get" ? fields : { ...fields, page_size: Number(oneOption(args, "--limit", "25")),
      ...Object.fromEntries(filters.filter((key) => valuesFor(args, `--${key}`).length > 0).map((key) => [key, oneOption(args, `--${key}`, "")])),
    };
    if (!validExpenseScheduleListOptions(options)) return invalidInput("Expense schedule read options are invalid.");
    const authenticated = await authenticatedProfile(args, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    const session = { credentials: authenticated.credentials, profile: authenticated.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(authenticated.name, credentials) };
    if (command === "list" && execution.listExpenseSchedules) return await readOutput(await execution.listExpenseSchedules({ ...session, options }), args.includes("--export"), execution);
    if (target && execution.getExpenseSchedule) return await readOutput(await execution.getExpenseSchedule({ ...session, resourceId: target.id, options }), args.includes("--export"), execution);
    return unsupportedCommand(`expenses schedules ${command}`);
  } catch (error) { return requestFailure(error); }
};

const summaryRead = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  try {
    if (!hasOnlyOptions(args, ["--range", "--start-date", "--end-date", "--profile"], ["--export"])
      || args.filter((arg) => arg === "--export").length > 1) return invalidInput("Payment summary options are invalid.");
    const range = oneOption(args, "--range", "month");
    const start = oneOption(args, "--start-date", "");
    const end = oneOption(args, "--end-date", "");
    const options = { range, ...(start ? { start_date: start } : {}), ...(end ? { end_date: end } : {}) };
    if (!validPaymentSummaryOptions(options)) return invalidInput("Payment summary options are invalid.");
    const authenticated = await authenticatedProfile(args, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    if (!execution.receivedPaymentSummary) return unsupportedCommand("payments received-summary");
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    return await readOutput(await execution.receivedPaymentSummary({ credentials: authenticated.credentials, profile: authenticated.profile, options, persistCredentials }), args.includes("--export"), execution);
  } catch (error) { return requestFailure(error); }
};

const bookingRead = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  try {
    if (!hasOnlyOptions(args, ["--hours", "--profile"], ["--export"])
      || args.filter((arg) => arg === "--export").length > 1 || valuesFor(args, "--hours").length > 1) return invalidInput("Booking summary options are invalid.");
    const hoursValue = oneOption(args, "--hours", "");
    const options = hoursValue ? { hours: /^\d+$/u.test(hoursValue) ? Number(hoursValue) : NaN } : {};
    if (!validBookingSummaryOptions(options)) return invalidInput("Booking summary options are invalid.");
    const authenticated = await authenticatedProfile(args, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    if (!execution.upcomingBookings) return unsupportedCommand("bookings upcoming");
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    return await readOutput(await execution.upcomingBookings({ credentials: authenticated.credentials, profile: authenticated.profile, options, persistCredentials }), args.includes("--export"), execution);
  } catch (error) { return requestFailure(error); }
};

const bookingCapabilityRead = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  try {
    if (!hasOnlyOptions(args, ["--profile"], ["--export"]) || args.filter((arg) => arg === "--export").length > 1
      || valuesFor(args, "--profile").length > 1) return invalidInput("Booking capability options are invalid.");
    const authenticated = await authenticatedProfile(args, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    if (!execution.bookingCapabilities) return unsupportedCommand("bookings capabilities");
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    return await readOutput(await execution.bookingCapabilities({ credentials: authenticated.credentials, profile: authenticated.profile,
      persistCredentials }), args.includes("--export"), execution);
  } catch (error) { return requestFailure(error); }
};

const communicationRead = async (resource: CommunicationResource, args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  try {
    const target = resourceTarget(args, ["--profile", "--page", "--limit"], ["--export"]);
    if (!target || target.options.filter((arg) => arg === "--export").length > 1
      || ["--profile", "--page", "--limit"].some((flag) => valuesFor(target.options, flag).length > 1 || valuesFor(target.options, flag).some((value) => !value))) return invalidInput("Communication history options are invalid.");
    const rawPage = oneOption(target.options, "--page", "1");
    const rawLimit = oneOption(target.options, "--limit", "10");
    const options = { page: /^[1-9]\d*$/u.test(rawPage) ? Number(rawPage) : NaN, page_size: /^[1-9]\d*$/u.test(rawLimit) ? Number(rawLimit) : NaN };
    if (!validCommunicationOptions(options)) return invalidInput("Communication history options are invalid.");
    const authenticated = await authenticatedProfile(target.options, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    if (!execution.readCommunications) return unsupportedCommand(`${resource} communications`);
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    return await readOutput(await execution.readCommunications({ credentials: authenticated.credentials, profile: authenticated.profile,
      resource, resourceId: target.id, options, persistCredentials }), target.options.includes("--export"), execution);
  } catch (error) { return requestFailure(error); }
};

const serviceHistoryRead = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  try {
    const target = resourceTarget(args, ["--profile", "--limit", "--cursor"], ["--export"]);
    if (!target || target.options.filter((arg) => arg === "--export").length > 1
      || ["--profile", "--limit", "--cursor"].some((flag) => valuesFor(target.options, flag).length > 1
        || valuesFor(target.options, flag).some((value) => !value))) return invalidInput("Service history options are invalid.");
    const rawLimit = oneOption(target.options, "--limit", "25");
    const options = { limit: /^[1-9]\d*$/u.test(rawLimit) ? Number(rawLimit) : NaN,
      ...(target.options.includes("--cursor") ? { cursor: oneOption(target.options, "--cursor", "") } : {}) };
    if (!validServiceHistoryOptions(options)) return invalidInput("Service history options are invalid.");
    const authenticated = await authenticatedProfile(target.options, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    if (!execution.readServiceHistory) return unsupportedCommand("services history");
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    return await readOutput(await execution.readServiceHistory({ credentials: authenticated.credentials, profile: authenticated.profile,
      resourceId: target.id, options, persistCredentials }), target.options.includes("--export"), execution);
  } catch (error) { return requestFailure(error); }
};

const servicePaymentRead = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  try {
    const flags = ["--profile", "--limit", "--cursor", "--fields", "--search", "--status", "--date-field", "--start", "--end", "--sort", "--dir"];
    const target = resourceTarget(args, flags, ["--export"]);
    if (!target || target.options.filter((arg) => arg === "--export").length > 1
      || flags.some((flag) => valuesFor(target.options, flag).length > 1 || valuesFor(target.options, flag).some((value) => !value))) return invalidInput("Service payment options are invalid.");
    const options = crmListOptions("payments", target.options);
    if (!validServicePaymentOptions(options)) return invalidInput("Service payment options are invalid.");
    const authenticated = await authenticatedProfile(target.options, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    if (!execution.readServicePayments) return unsupportedCommand("services payments");
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    return await readOutput(await execution.readServicePayments({ credentials: authenticated.credentials, profile: authenticated.profile,
      resourceId: target.id, options, persistCredentials }), target.options.includes("--export"), execution);
  } catch (error) { return requestFailure(error); }
};

const taxReadOptions = (args: readonly string[]): TaxReportOptions | undefined => {
  try {
    const mapping = { "--range": "range", "--start-date": "start_date", "--end-date": "end_date", "--authority": "authority",
      "--province": "province", "--currency": "currency", "--entry-type": "entry_type", "--page": "page", "--limit": "page_size", "--fields": "fields" };
    if (!hasOnlyOptions(args, [...Object.keys(mapping), "--profile"], ["--export"])
      || args.filter((arg) => arg === "--export").length > 1) return undefined;
    const options = Object.fromEntries(Object.entries(mapping).flatMap(([flag, key]): readonly (readonly [string, unknown])[] => {
      const value = oneOption(args, flag);
      if (!value) return [];
      if (key === "page" || key === "page_size") return [[key, /^[1-9]\d*$/u.test(value) ? Number(value) : null]];
      return [[key, key === "fields" ? value.split(",") : value]];
    }));
    return validTaxReportOptions(options) ? options : undefined;
  } catch { return undefined; }
};

const taxRead = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const options = taxReadOptions(args);
  if (!options) return invalidInput("Tax report options are invalid.");
  try {
    const authenticated = await authenticatedProfile(args, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    if (!execution.readTaxReport) return unsupportedCommand("reports taxes");
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    return await readOutput(await execution.readTaxReport({ credentials: authenticated.credentials, profile: authenticated.profile, options, persistCredentials }), args.includes("--export"), execution);
  } catch (error) { return requestFailure(error); }
};

const marginReadOptions = (args: readonly string[]): MarginReportOptions | undefined => {
  try {
    const mapping = { "--kind": "kind", "--range": "range", "--start-date": "start_date", "--end-date": "end_date",
      "--page": "page", "--limit": "page_size", "--fields": "fields" };
    if (!hasOnlyOptions(args, [...Object.keys(mapping), "--profile"], ["--export"])
      || args.filter((arg) => arg === "--export").length > 1) return undefined;
    const options = Object.fromEntries(Object.entries(mapping).flatMap(([flag, key]): readonly (readonly [string, unknown])[] => {
      const value = oneOption(args, flag);
      if (!value) return [];
      if (key === "page" || key === "page_size") return [[key, /^[1-9]\d*$/u.test(value) ? Number(value) : null]];
      return [[key, key === "fields" ? value.split(",") : value]];
    }));
    return validMarginReportOptions(options) ? options : undefined;
  } catch { return undefined; }
};

const marginRead = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const options = marginReadOptions(args);
  if (!options) return invalidInput("Margin report options are invalid.");
  try {
    const authenticated = await authenticatedProfile(args, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    if (!execution.readMarginReport) return unsupportedCommand("reports margin");
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    return await readOutput(await execution.readMarginReport({ credentials: authenticated.credentials, profile: authenticated.profile,
      options, persistCredentials }), args.includes("--export"), execution);
  } catch (error) { return requestFailure(error); }
};

const salesReadOptions = (args: readonly string[]): SalesReportOptions | undefined => {
  try {
    const mapping = { "--mode": "mode", "--start-date": "start_date", "--end-date": "end_date", "--dir": "sort_dir",
      "--currency": "currency", "--limit": "page_size", "--cursor": "cursor" };
    if (!hasOnlyOptions(args, [...Object.keys(mapping), "--profile"], ["--export"])
      || args.filter((arg) => arg === "--export").length > 1) return undefined;
    const entries = Object.entries(mapping).flatMap(([flag, key]): readonly (readonly [string, unknown])[] => {
      const value = oneOption(args, flag);
      if (!value) return [];
      return [[key, key === "page_size" ? /^[1-9]\d*$/u.test(value) ? Number(value) : null : value]];
    });
    const options = { ...Object.fromEntries(entries), ...(args.includes("--export") ? { export: true } : {}) };
    return validSalesReportOptions(options) ? options : undefined;
  } catch { return undefined; }
};

const salesRead = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const options = salesReadOptions(args);
  if (!options) return invalidInput("Sales report options are invalid.");
  try {
    const authenticated = await authenticatedProfile(args, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    if (!execution.readSalesReport) return unsupportedCommand("reports sales");
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    return await readOutput(await execution.readSalesReport({ credentials: authenticated.credentials, profile: authenticated.profile,
      options, persistCredentials }), options.export === true, execution);
  } catch (error) { return requestFailure(error); }
};

const operatingExpenseReadOptions = (args: readonly string[]): OperatingExpenseReportOptions | undefined => {
  const mapping = { "--range": "range", "--start-date": "start_date", "--end-date": "end_date",
    "--currency": "currency", "--category": "category", "--page": "page", "--limit": "page_size", "--view": "view" };
  try {
    if (!hasOnlyOptions(args, [...Object.keys(mapping), "--profile"], ["--export"])
      || args.filter((arg) => arg === "--export").length > 1) return undefined;
    const options = Object.fromEntries(Object.entries(mapping).flatMap(([flag, key]): readonly (readonly [string, unknown])[] => {
      const value = oneOption(args, flag);
      if (!value) return [];
      return [[key, key === "page" || key === "page_size" ? (/^[1-9]\d*$/u.test(value) ? Number(value) : null) : value]];
    }));
    return validOperatingExpenseReportOptions(options) ? options : undefined;
  } catch { return undefined; }
};

const operatingExpenseRead = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const options = operatingExpenseReadOptions(args);
  if (!options) return invalidInput("Operating expense report options are invalid.");
  try {
    const authenticated = await authenticatedProfile(args, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    if (!execution.readOperatingExpenseReport) return unsupportedCommand("reports operating-expenses");
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    return await readOutput(await execution.readOperatingExpenseReport({ credentials: authenticated.credentials, profile: authenticated.profile,
      options, persistCredentials }), args.includes("--export"), execution);
  } catch (error) { return requestFailure(error); }
};

const crmRead = async (resource: "customers" | "leads" | "payments" | "services" | "quotes" | "catalog", args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [command, ...options] = args;
  if ((resource === "customers" || resource === "leads") && command === "create") return recordCreate(resource, options, dependencies, execution);
  if (resource === "leads" && command === "promote") return leadPromotion(options, dependencies, execution);
  if (resource === "payments" && command === "mark-received") return markPaymentReceived(options, dependencies, execution);
  if ((resource === "customers" || resource === "leads") && command === "update") return recordUpdate(resource, options, dependencies, execution);
  if (resource === "quotes" && (command === "create" || command === "update" || command === "accept" || command === "decline")) return quoteWrite(command, options, dependencies, execution);
  if (resource === "services" && (command === "create" || command === "update")) return serviceWrite(command, options, dependencies, execution);
  if (resource === "services" && (command === "transition" || command === "deliver")) return serviceLifecycleWrite(command, options, dependencies, execution);
  if (resource === "services" && command === "deposit") return serviceDepositWrite(options, dependencies, execution);
  try {
    if (beforeSeparator(options).filter((option) => option === "--export").length > 1) return invalidInput("Use --export only once.");
    const listOptions = command === "list" ? crmListOptions(resource, options) : undefined;
    const target = command === "get" ? resourceTarget(options, ["--profile", "--fields"], ["--export"]) : undefined;
    if (command === "get" && !target) return invalidInput(`${resource} get requires one opaque ID and optional --profile, --fields or --export.`);
    if (command !== "list" && command !== "get") return unsupportedCommand(`${resource} ${command ?? ""}`.trim());
    const fields = command === "get" ? oneOption(target?.options ?? [], "--fields", "").split(",").filter(Boolean) : [];
    if (resource === "payments" && !validPaymentQuery({ fields })) return invalidInput("Payment read options are invalid.");
    if (["catalog", "quotes", "services"].includes(resource) && !validSalesSearch(listOptions?.search ?? "")) return invalidInput("Search is limited to 120 Unicode characters and must contain well-formed Unicode.");
    if (resource === "catalog" && (!validCatalogReadFields(listOptions?.fields ?? fields)
      || (listOptions && (!Number.isInteger(listOptions.limit) || (listOptions.limit ?? 25) < 1 || (listOptions.limit ?? 25) > 100)))) return invalidInput("Catalog read options are invalid.");
    if (resource === "quotes" && (!validQuoteReadFields(listOptions?.fields ?? fields)
      || (listOptions && (!Number.isInteger(listOptions.limit) || (listOptions.limit ?? 25) < 1 || (listOptions.limit ?? 25) > 100)))) return invalidInput("Quote read options are invalid.");
    if (resource === "services" && (!validServiceReadFields(listOptions?.fields ?? fields, command === "get")
      || (listOptions && (!Number.isInteger(listOptions.limit) || (listOptions.limit ?? 25) < 1 || (listOptions.limit ?? 25) > 100)))) return invalidInput("Service read options are invalid.");
    const authenticated = await authenticatedProfile(target?.options ?? options, dependencies);
    if ("exitCode" in authenticated) return authenticated;
    const persistCredentials: PersistCredentials = (credentials) => dependencies.saveCredentials(authenticated.name, credentials);
    const explicit = beforeSeparator(options).includes("--export");
    const list = resource === "catalog" ? execution.listCatalog : resource === "quotes" ? execution.listQuotes : resource === "services" ? execution.listServices : resource === "customers" ? execution.listCustomers : resource === "leads" ? execution.listLeads : execution.listPayments;
    const get = resource === "catalog" ? execution.getCatalogItem : resource === "quotes" ? execution.getQuote : resource === "services" ? execution.getService : resource === "customers" ? execution.getCustomer : resource === "leads" ? execution.getLead : execution.getPayment;
    if (listOptions && list) return await readOutput(await list({ credentials: authenticated.credentials, options: listOptions, persistCredentials, profile: authenticated.profile }), explicit, execution);
    if (!get || listOptions) return unsupportedCommand(`${resource} ${command}`);
    return await readOutput(await get({ credentials: authenticated.credentials, persistCredentials, profile: authenticated.profile, resourceId: target?.id ?? "", ...(fields.length ? { options: { fields } } : {}) }), explicit, execution);
  } catch (error) {
    return requestFailure(error);
  }
};

const recordCreate = async (resource: "customers" | "leads", args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [mode, ...targetArgs] = args;
  if (mode !== "preview" && mode !== "execute" && mode !== "status") return invalidInput(`Use ${resource} create preview, execute, or status.`);
  const target = mode === "preview" ? undefined : resourceTarget(targetArgs, ["--profile", "--idempotency-key"],
    mode === "execute" ? ["--receipt-stdin"] : []);
  if (mode === "preview" && (!hasOnlyOptions(targetArgs, ["--profile"], ["--input-stdin"])
    || targetArgs.filter((arg) => arg === "--input-stdin").length !== 1)) {
    return invalidInput("Record preview requires piped JSON with --input-stdin.");
  }
  if (mode !== "preview" && !target) return invalidInput("Record execution and status require a preview ID and idempotency key.");
  if ((target?.options.filter((arg) => arg === "--receipt-stdin").length ?? 0) > 1) return invalidInput("Use --receipt-stdin only once.");
  try {
    const options = target?.options ?? targetArgs;
    const key = mode === "preview" ? "" : oneOption(options, "--idempotency-key", "");
    if (mode !== "preview" && (!isUuid(target?.id) || !isUuid(key))) return invalidInput("Record execution and status require a preview UUID and --idempotency-key UUID.");
    const selected = await authenticatedProfile(options, dependencies);
    if ("exitCode" in selected) return selected;
    const session = { credentials: selected.credentials, profile: selected.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(selected.name, credentials) };
    if (mode === "preview") {
      const preview = resource === "customers" ? execution.previewCustomerCreate : execution.previewLeadCreate;
      if (!execution.readRecordProposal || !preview) throw new Error("Record write runtime unavailable");
      return resourceOutput(await preview({ ...session, proposal: { record: await execution.readRecordProposal(resource) } }));
    }
    if (mode === "status") {
      const status = resource === "customers" ? execution.customerCreateStatus : execution.leadCreateStatus;
      if (!status) throw new Error("Record status runtime unavailable");
      return resourceOutput(await status({ ...session, query: { preview_id: target?.id ?? "", idempotency_key: key } }));
    }
    const executeCreate = resource === "customers" ? execution.executeCustomerCreate : execution.executeLeadCreate;
    if (!execution.readApprovalReceipt || !executeCreate) throw new Error("Record write runtime unavailable");
    return resourceOutput(await executeCreate({ ...session, approval: { preview_id: target?.id ?? "", idempotency_key: key,
      approval_receipt: await execution.readApprovalReceipt(options.includes("--receipt-stdin")) } }));
  } catch (error) { return requestFailure(error); }
};

const leadPromotion = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [mode, ...targetArgs] = args;
  if (mode !== "preview" && mode !== "execute" && mode !== "status") return invalidInput("Use leads promote preview, execute, or status.");
  const target = resourceTarget(targetArgs, mode === "preview" ? ["--profile"] : ["--profile", "--idempotency-key"],
    mode === "execute" ? ["--receipt-stdin"] : []);
  if (!target) return invalidInput("Promotion requires one opaque lead ID or preview ID with safe options.");
  const key = mode === "preview" ? "" : oneOption(target.options, "--idempotency-key", "");
  if (mode !== "preview" && (!isUuid(target.id) || !isUuid(key))) return invalidInput("Promotion execution and status require a preview UUID and --idempotency-key UUID.");
  try {
    const selected = await authenticatedProfile(target.options, dependencies);
    if ("exitCode" in selected) return selected;
    const session = { credentials: selected.credentials, profile: selected.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(selected.name, credentials) };
    if (mode === "preview") {
      if (!execution.previewLeadPromotion) throw new Error("Promotion runtime unavailable");
      return resourceOutput(await execution.previewLeadPromotion({ ...session, proposal: { record: { leadId: target.id } } }));
    }
    if (mode === "status") {
      if (!execution.leadPromotionStatus) throw new Error("Promotion status runtime unavailable");
      return resourceOutput(await execution.leadPromotionStatus({ ...session, query: { preview_id: target.id, idempotency_key: key } }));
    }
    if (!execution.readApprovalReceipt || !execution.executeLeadPromotion) throw new Error("Promotion runtime unavailable");
    return resourceOutput(await execution.executeLeadPromotion({ ...session, approval: { preview_id: target.id, idempotency_key: key,
      approval_receipt: await execution.readApprovalReceipt(target.options.includes("--receipt-stdin")) } }));
  } catch (error) { return requestFailure(error); }
};

const markPaymentReceived = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [mode, ...targetArgs] = args;
  if (mode !== "preview" && mode !== "execute" && mode !== "status") return invalidInput("Use payments mark-received preview, execute, or status.");
  const preview = mode === "preview";
  const target = resourceTarget(targetArgs, preview ? ["--profile"] : ["--profile", "--idempotency-key"],
    mode === "execute" ? ["--receipt-stdin"] : [], preview ? validReceivedPaymentId : isUuid);
  if (!target || target.options.filter(option => option === "--receipt-stdin").length > 1) {
    return invalidInput("Use one opaque payment or preview ID and the documented options.");
  }
  try {
    const key = preview ? "" : oneOption(target.options, "--idempotency-key", "");
    if (!preview && !isUuid(key)) {
      return invalidInput("Use the original idempotency UUID for execution or status.");
    }
    const selected = await authenticatedProfile(target.options, dependencies);
    if ("exitCode" in selected) return selected;
    const session = { credentials: selected.credentials, profile: selected.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(selected.name, credentials) };
    if (preview) {
      if (!execution.previewPaymentReceived) return unsupportedCommand("payments mark-received preview");
      return resourceOutput(await execution.previewPaymentReceived({ ...session, proposal: { payment_id: target.id } }));
    }
    const identity = { preview_id: target.id, idempotency_key: key };
    if (mode === "status") {
      if (!execution.paymentReceivedStatus) return unsupportedCommand("payments mark-received status");
      return resourceOutput(await execution.paymentReceivedStatus({ ...session, query: identity }));
    }
    if (!execution.readApprovalReceipt || !execution.executePaymentReceived) return unsupportedCommand("payments mark-received execute");
    const approval_receipt = await execution.readApprovalReceipt(target.options.includes("--receipt-stdin"));
    return resourceOutput(await execution.executePaymentReceived({ ...session, approval: { ...identity, approval_receipt } }));
  } catch (error) { return requestFailure(error); }
};

const recordUpdate = async (resource: "customers" | "leads", args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [mode, ...targetArgs] = args;
  if (mode !== "preview" && mode !== "execute" && mode !== "status") return invalidInput(`Use ${resource} update preview, execute, or status.`);
  const preview = resource === "customers" ? execution.previewCustomerUpdate : execution.previewLeadUpdate;
  const executeUpdate = resource === "customers" ? execution.executeCustomerUpdate : execution.executeLeadUpdate;
  const status = resource === "customers" ? execution.customerUpdateStatus : execution.leadUpdateStatus;
  const target = resourceTarget(targetArgs, mode === "preview" ? ["--profile"] : ["--profile", "--idempotency-key"], mode === "preview" ? ["--input-stdin"] : mode === "execute" ? ["--receipt-stdin"] : []);
  if (!target) return invalidInput("Unsupported update target or option. Receipts and changes must never be passed as argument values.");
  const { id, options } = target;
  if (options.filter((value) => value === "--input-stdin" || value === "--receipt-stdin").length > 1) return invalidInput("Use each input flag only once.");
  if (mode === "preview" && !options.includes("--input-stdin")) return invalidInput("Preview changes require piped JSON with --input-stdin.");
  try {
    const key = mode !== "preview" ? oneOption(options, "--idempotency-key", "") : "";
    if (mode !== "preview" && (!isUuid(id) || !isUuid(key))) return invalidInput("Execution and status require a preview UUID and --idempotency-key UUID.");
    const selected = await authenticatedProfile(options, dependencies);
    if ("exitCode" in selected) return selected;
    const session = { credentials: selected.credentials, profile: selected.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(selected.name, credentials) };
    if (mode === "preview") {
      if (!execution.readChanges || !preview) throw new Error("Write runtime unavailable");
      return resourceOutput(await preview({ ...session, proposal: { resource_id: id, changes: await execution.readChanges() } }));
    }
    if (mode === "status") {
      if (!status) throw new Error("Status runtime unavailable");
      return resourceOutput(await status({ ...session, query: { preview_id: id, idempotency_key: key } }));
    }
    if (!execution.readApprovalReceipt || !executeUpdate) throw new Error("Write runtime unavailable");
    return resourceOutput(await executeUpdate({ ...session, approval: { preview_id: id, idempotency_key: key,
      approval_receipt: await execution.readApprovalReceipt(options.includes("--receipt-stdin")) } }));
  } catch (error) { return requestFailure(error); }
};

const quoteWrite = async (operation: "create" | "update" | "accept" | "decline", args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [mode, ...targetArgs] = args;
  if (mode !== "preview" && mode !== "execute" && mode !== "status") return invalidInput(`Use quotes ${operation} preview, execute, or status.`);
  const lifecycle = operation === "accept" || operation === "decline";
  const target = mode === "preview" && operation === "create" ? undefined
    : resourceTarget(targetArgs, mode === "preview" ? ["--profile"] : ["--profile", "--idempotency-key"],
      mode === "preview" ? lifecycle ? [] : ["--input-stdin"] : mode === "execute" ? ["--receipt-stdin"] : []);
  if (mode === "preview" && ((operation === "create" && !hasOnlyOptions(targetArgs, ["--profile"], ["--input-stdin"]))
    || (operation === "update" && (!target || !validResourceId(target.id)))
    || (lifecycle && (!target || !validResourceId(target.id)))
    || (!lifecycle && targetArgs.filter((arg) => arg === "--input-stdin").length !== 1))) return invalidInput(
      lifecycle ? `Quote ${operation} preview requires one opaque quote ID and optional --profile.`
        : "Quote preview requires piped JSON with --input-stdin.");
  if (mode !== "preview" && !target) return invalidInput("Quote execution and status require a preview ID and idempotency key.");
  if ((target?.options.filter((arg) => arg === "--receipt-stdin").length ?? 0) > 1) return invalidInput("Use --receipt-stdin only once.");
  try {
    const options = target?.options ?? targetArgs;
    const key = mode === "preview" ? "" : oneOption(options, "--idempotency-key", "");
    if (mode !== "preview" && (!isUuid(target?.id) || !isUuid(key))) return invalidInput("Quote execution and status require a preview UUID and --idempotency-key UUID.");
    const selected = await authenticatedProfile(options, dependencies);
    if ("exitCode" in selected) return selected;
    const session = { credentials: selected.credentials, profile: selected.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(selected.name, credentials) };
    if (mode === "preview") {
      if (lifecycle) {
        const preview = operation === "accept" ? execution.previewQuoteAccept : execution.previewQuoteDecline;
        if (!preview) throw new Error(`Quote ${operation} runtime unavailable`);
        return resourceOutput(await preview({ ...session, proposal: { resource_id: target?.id ?? "" } }));
      }
      if (!execution.readQuoteProposal) throw new Error("Quote write runtime unavailable");
      const quote = await execution.readQuoteProposal();
      if (operation === "create") {
        if (!execution.previewQuoteCreate) throw new Error("Quote write runtime unavailable");
        return resourceOutput(await execution.previewQuoteCreate({ ...session, proposal: { quote } }));
      }
      if (!execution.previewQuoteUpdate) throw new Error("Quote write runtime unavailable");
      return resourceOutput(await execution.previewQuoteUpdate({ ...session, proposal: { resource_id: target?.id ?? "", quote } }));
    }
    if (mode === "status") {
      const status = operation === "create" ? execution.quoteCreateStatus
        : operation === "update" ? execution.quoteUpdateStatus
          : operation === "accept" ? execution.quoteAcceptStatus : execution.quoteDeclineStatus;
      if (!status) throw new Error("Quote status runtime unavailable");
      return resourceOutput(await status({ ...session, query: { preview_id: target?.id ?? "", idempotency_key: key } }));
    }
    const execute = operation === "create" ? execution.executeQuoteCreate
      : operation === "update" ? execution.executeQuoteUpdate
        : operation === "accept" ? execution.executeQuoteAccept : execution.executeQuoteDecline;
    if (!execution.readApprovalReceipt || !execute) throw new Error("Quote write runtime unavailable");
    return resourceOutput(await execute({ ...session, approval: { preview_id: target?.id ?? "", idempotency_key: key,
      approval_receipt: await execution.readApprovalReceipt(options.includes("--receipt-stdin")) } }));
  } catch (error) { return requestFailure(error); }
};

const serviceWrite = async (operation: "create" | "update", args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [mode, ...targetArgs] = args;
  if (mode !== "preview" && mode !== "execute" && mode !== "status") return invalidInput(`Use services ${operation} preview, execute, or status.`);
  const target = mode === "preview" && operation === "create" ? undefined
    : resourceTarget(targetArgs, mode === "preview" ? ["--profile"] : ["--profile", "--idempotency-key"],
      mode === "preview" ? ["--input-stdin"] : mode === "execute" ? ["--receipt-stdin"] : []);
  if (mode === "preview" && ((operation === "create" && !hasOnlyOptions(targetArgs, ["--profile"], ["--input-stdin"]))
    || (operation === "update" && (!target || !validResourceId(target.id)))
    || targetArgs.filter((arg) => arg === "--input-stdin").length !== 1)) return invalidInput(
      operation === "update" ? "Service update preview requires one opaque service ID and piped JSON with --input-stdin."
        : "Service preview requires piped JSON with --input-stdin.");
  if (mode !== "preview" && !target) return invalidInput("Service execution and status require a preview ID and idempotency key.");
  if ((target?.options.filter((arg) => arg === "--receipt-stdin").length ?? 0) > 1) return invalidInput("Use --receipt-stdin only once.");
  try {
    const options = target?.options ?? targetArgs;
    const key = mode === "preview" ? "" : oneOption(options, "--idempotency-key", "");
    if (mode !== "preview" && (!isUuid(target?.id) || !isUuid(key))) return invalidInput("Service execution and status require a preview UUID and --idempotency-key UUID.");
    if (mode === "preview" && (!execution.readServiceProposal || (operation === "create" ? !execution.previewServiceCreate : !execution.previewServiceUpdate))) throw new Error("Service write runtime unavailable");
    const service = mode === "preview" && execution.readServiceProposal ? await execution.readServiceProposal() : undefined;
    if (mode === "preview" && (!service || (operation === "create" && !validResourceId(service.customerId)))) return invalidInput("Service preview requires a valid customerId.");
    const selected = await authenticatedProfile(options, dependencies);
    if ("exitCode" in selected) return selected;
    const session = { credentials: selected.credentials, profile: selected.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(selected.name, credentials) };
    if (mode === "preview") {
      if (operation === "create") {
        if (!execution.previewServiceCreate || !service) throw new Error("Service write runtime unavailable");
        return resourceOutput(await execution.previewServiceCreate({ ...session, proposal: { service } }));
      }
      if (!execution.previewServiceUpdate || !service) throw new Error("Service write runtime unavailable");
      return resourceOutput(await execution.previewServiceUpdate({ ...session, proposal: { resource_id: target?.id ?? "", service } }));
    }
    if (mode === "status") {
      const status = operation === "create" ? execution.serviceCreateStatus : execution.serviceUpdateStatus;
      if (!status) throw new Error("Service status runtime unavailable");
      return resourceOutput(await status({ ...session, query: { preview_id: target?.id ?? "", idempotency_key: key } }));
    }
    const execute = operation === "create" ? execution.executeServiceCreate : execution.executeServiceUpdate;
    if (!execution.readApprovalReceipt || !execute) throw new Error("Service write runtime unavailable");
    return resourceOutput(await execute({ ...session, approval: { preview_id: target?.id ?? "",
      idempotency_key: key, approval_receipt: await execution.readApprovalReceipt(options.includes("--receipt-stdin")) } }));
  } catch (error) { return requestFailure(error); }
};

const serviceLifecycleWrite = async (action: "transition" | "deliver", args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [mode, ...targetArgs] = args;
  if (mode !== "preview" && mode !== "execute" && mode !== "status") return invalidInput(`Use services ${action} preview, execute, or status.`);
  const target = resourceTarget(targetArgs, mode === "preview" ? action === "transition" ? ["--profile", "--status"] : ["--profile"]
    : ["--profile", "--idempotency-key"],
    mode === "execute" ? ["--receipt-stdin"] : []);
  if (!target) return invalidInput(`Service ${action} requires one opaque service or preview ID.`);
  const options = target.options;
  if (valuesFor(options, "--profile").length > 1) return invalidInput("Use --profile only once.");
  const statusValues = valuesFor(options, "--status");
  const keyValues = valuesFor(options, "--idempotency-key");
  const toStatus = mode === "preview" && statusValues.length === 1 ? statusValues[0] ?? "" : "";
  const key = mode !== "preview" && keyValues.length === 1 ? keyValues[0] ?? "" : "";
  if (mode === "preview" && !validResourceId(target.id)) return invalidInput("Preview requires one opaque service ID.");
  if (mode === "preview" && action === "transition" && (statusValues.length !== 1
    || !["backlog", "in_progress", "executed", "cancelled"].includes(toStatus))) return invalidInput(
      "Transition preview requires one opaque service ID and --status backlog, in_progress, executed, or cancelled. Delivery is separate.");
  if (mode !== "preview" && (!isUuid(target.id) || !isUuid(key) || keyValues.length !== 1
    || (mode === "status" && options.includes("--receipt-stdin"))
    || (mode === "execute" && options.filter((value) => value === "--receipt-stdin").length > 1))) return invalidInput(
      `${action} execution and status require a preview UUID and one --idempotency-key UUID.`);
  try {
    const selected = await authenticatedProfile(options, dependencies);
    if ("exitCode" in selected) return selected;
    const session = { credentials: selected.credentials, profile: selected.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(selected.name, credentials) };
    if (mode === "preview") {
      if (action === "deliver") {
        if (!execution.previewServiceDelivery) throw new Error("Service delivery runtime unavailable");
        return resourceOutput(await execution.previewServiceDelivery({ ...session, proposal: { resource_id: target.id } }));
      }
      if (!execution.previewServiceTransition) throw new Error("Service transition runtime unavailable");
      return resourceOutput(await execution.previewServiceTransition({ ...session, proposal: { resource_id: target.id,
        status: toStatus as "backlog" | "in_progress" | "executed" | "cancelled" } }));
    }
    if (mode === "status") {
      const status = action === "deliver" ? execution.serviceDeliveryStatus : execution.serviceTransitionStatus;
      if (!status) throw new Error("Service lifecycle status runtime unavailable");
      return resourceOutput(await status({ ...session, query: { preview_id: target.id, idempotency_key: key } }));
    }
    const execute = action === "deliver" ? execution.executeServiceDelivery : execution.executeServiceTransition;
    if (!execution.readApprovalReceipt || !execute) throw new Error("Service lifecycle runtime unavailable");
    return resourceOutput(await execute({ ...session, approval: { preview_id: target.id,
      idempotency_key: key, approval_receipt: await execution.readApprovalReceipt(options.includes("--receipt-stdin")) } }));
  } catch (error) { return requestFailure(error); }
};

const serviceDepositWrite = async (args: readonly string[], dependencies: CliStorage, execution: CliRuntime): Promise<CliResult> => {
  const [mode, ...targetArgs] = args;
  if (mode !== "preview" && mode !== "execute" && mode !== "status") return invalidInput("Use services deposit preview, execute, or status.");
  const target = resourceTarget(targetArgs, mode === "preview" ? ["--profile"] : ["--profile", "--idempotency-key"],
    mode === "preview" ? ["--input-stdin"] : mode === "execute" ? ["--receipt-stdin"] : []);
  if (!target) return invalidInput("Service deposit commands require one service or preview ID and supported options.");
  const { id, options } = target;
  if (valuesFor(options, "--profile").length > 1) return invalidInput("Use --profile only once.");
  const keys = valuesFor(options, "--idempotency-key");
  const key = keys[0];
  if (mode === "preview" && options.filter((value) => value === "--input-stdin").length !== 1) {
    return invalidInput("Deposit preview requires piped JSON with --input-stdin.");
  }
  if (mode !== "preview" && (!isUuid(id) || keys.length !== 1 || !isUuid(key))) {
    return invalidInput("Deposit execution and status require a preview UUID and one --idempotency-key UUID.");
  }
  if (options.filter((value) => value === "--receipt-stdin").length > 1) return invalidInput("Use --receipt-stdin only once.");
  try {
    const selected = await authenticatedProfile(options, dependencies);
    if ("exitCode" in selected) return selected;
    const session = { credentials: selected.credentials, profile: selected.profile,
      persistCredentials: (credentials: import("./profile-store.js").StoredCredentials): Promise<void> => dependencies.saveCredentials(selected.name, credentials) };
    if (mode === "preview") {
      if (!execution.previewServiceDeposit || !execution.readChanges) throw new Error("Service deposit preview runtime unavailable");
      const terms = await execution.readChanges();
      if (!validServiceDepositTerms(terms)) return invalidInput("Deposit preview requires a valid exact CAD amount, due date, due text and memo.");
      return resourceOutput(await execution.previewServiceDeposit({ ...session, proposal: { ...terms, resource_id: id } }));
    }
    const query = { preview_id: id, idempotency_key: key ?? "" };
    if (mode === "status") {
      if (!execution.serviceDepositStatus) throw new Error("Service deposit status runtime unavailable");
      return resourceOutput(await execution.serviceDepositStatus({ ...session, query }));
    }
    if (!execution.executeServiceDeposit || !execution.readApprovalReceipt) throw new Error("Service deposit execution runtime unavailable");
    return resourceOutput(await execution.executeServiceDeposit({ ...session, approval: { ...query,
      approval_receipt: await execution.readApprovalReceipt(options.includes("--receipt-stdin")) } }));
  } catch (error) { return requestFailure(error); }
};

/** Resolves a CLI invocation without printing OAuth credentials or mutating user input. */
export const run = async (args: readonly string[], dependencies: CliStorage = storage, execution: CliRuntime = runtime, onVerification: (device: DeviceAuthorization) => void = () => undefined): Promise<CliResult> => {
  const optionArgs = beforeSeparator(args);
  if (args[0] === "--json" || (!args.includes("--") && args.at(-1) === "--json")) {
    const normalized = args[0] === "--json" ? args.slice(1) : args.slice(0, -1);
    if (beforeSeparator(normalized).includes("--json")) return invalidInput("Use --json only once.");
    const resolved = await run(normalized, dependencies, execution, onVerification);
    return resolved.exitCode === 0 && (normalized.length === 0 || beforeSeparator(normalized).includes("--help") || beforeSeparator(normalized).includes("-h"))
      ? output({ help: resolved.message }) : resolved;
  }
  const [first, second] = args;
  if (args.length === 1 && (first === "--version" || first === "version")) return output({ version: packageVersion() });
  if (first === "diagnostics") return args.length === 1 ? output(diagnostics()) : invalidInput("diagnostics accepts no arguments other than --json.");
  if (args.length === 0 || optionArgs.includes("--help") || optionArgs.includes("-h")) return result(0, helpMessage, "stdout");
  if (dependencies.withProfileLock && (first === "catalog" || first === "quotes" || first === "services" || first === "customers" || first === "leads" || first === "payments" || first === "expenses" || first === "reports" || first === "bookings" || first === "auth")) {
    try {
      if (first === "auth" && second === "login") {
        const parsed = loginOptions(args.slice(2));
        if ("exitCode" in parsed) return parsed;
      }
      const { withProfileLock, ...unlockedStorage } = dependencies;
      const outcome = await withProfileLock(profileFrom(optionArgs), () => run(args, unlockedStorage, execution, onVerification));
      return outcome.cleanupFailed ? { ...outcome.result, warnings: [
        "The operation result is preserved, but profile-lock cleanup failed. Do not repeat a completed mutation. Stop commands and recover the abandoned profile lock before continuing.",
      ] } : outcome.result;
    } catch (error) {
      return profileFailure(error, "Profile operation failed. Stop concurrent commands, check credential storage and retry.");
    }
  }
  if (first === "expenses" && (second === "create" || second === "update")) return expenseWrite(second, args.slice(2), dependencies, execution);
  if (first === "expenses" && second === "schedules") return expenseScheduleRead(args.slice(2), dependencies, execution);
  if (first === "expenses") return expenseRead(args.slice(1), dependencies, execution);
  if (first === "bookings" && second === "upcoming") return bookingRead(args.slice(2), dependencies, execution);
  if (first === "bookings" && second === "capabilities") return bookingCapabilityRead(args.slice(2), dependencies, execution);
  if (first === "reports" && second === "taxes") return taxRead(args.slice(2), dependencies, execution);
  if (first === "reports" && second === "margin") return marginRead(args.slice(2), dependencies, execution);
  if (first === "reports" && second === "sales") return salesRead(args.slice(2), dependencies, execution);
  if (first === "reports" && second === "operating-expenses") return operatingExpenseRead(args.slice(2), dependencies, execution);
  if (first === "payments" && second === "received-summary") return summaryRead(args.slice(2), dependencies, execution);
  if (validCommunicationResource(first) && second === "communications") return communicationRead(first, args.slice(2), dependencies, execution);
  if (first === "services" && second === "history") return serviceHistoryRead(args.slice(2), dependencies, execution);
  if (first === "services" && second === "payments") return servicePaymentRead(args.slice(2), dependencies, execution);
  if (first === "customers" || first === "leads" || first === "payments" || first === "services" || first === "quotes" || first === "catalog") return crmRead(first, args.slice(1), dependencies, execution);
  if (first !== "auth") return unsupportedCommand(first ?? "");
  if (second === "login") return login(args.slice(2), dependencies, execution, onVerification);
  if (second === "status") return status(args.slice(2), dependencies);
  if (second === "check") return checkAuthentication(args.slice(2), dependencies, execution);
  if (second === "logout") return logout(args.slice(2), dependencies, execution);
  return unsupportedCommand(`auth ${second ?? ""}`.trim());
};

/** Writes the resolved CLI result only at the process boundary. */
export const execute = async (args: readonly string[], io: CliIo): Promise<number> => {
  const resolved = await run(args, storage, runtime, (device) => {
    io.error(escapeDisplayJson(JSON.stringify({ data: { user_code: device.userCode, verification_uri: device.verificationUriComplete ?? device.verificationUri }, meta: { contract_version: "v1" } })));
  });
  (resolved.stream === "stdout" ? io.log : io.error)(resolved.message);
  resolved.warnings?.forEach((message) => { io.error(escapeDisplayJson(JSON.stringify({ warning: { code: "profile_lock_cleanup_failed", message } }))); });
  return resolved.exitCode;
};

/** Compares real paths so invocation through an npm bin symlink runs the CLI. */
export const isCliEntrypoint = (
  entrypointPath: string | undefined,
  resolvePath: (path: string) => string,
  modulePath: string,
): boolean => entrypointPath !== undefined && resolvePath(entrypointPath) === resolvePath(modulePath);

if (isCliEntrypoint(process.argv[1], realpathSync, fileURLToPath(import.meta.url))) {
  const exitCode = await execute(process.argv.slice(2), console);
  // Process status is external I/O: let native cleanup and stdout drain normally.
  // eslint-disable-next-line no-restricted-syntax -- Sole process-boundary assignment; application data stays immutable.
  process.exitCode = exitCode;
}
