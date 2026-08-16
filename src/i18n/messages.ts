import type { Language } from "./types.js";

export type MessageKey =
  | "welcome"
  | "welcomePersonal"
  | "welcomeGeneric"
  | "whatWouldYouLike"
  | "mainMenuHeaderPersonal"
  | "mainMenuHeaderGeneric"
  | "mainMenuTagline"
  | "mainMenuTaglineBusiness"
  | "mainMenuPrompt"
  | "menuSectionPay"
  | "menuSectionPlan"
  | "menuSectionTrack"
  | "menuSectionWallet"
  | "menuSectionBusiness"
  | "menuSectionMoney"
  | "menuSectionAccount"
  | "menuSectionBudget"
  | "menuSectionFamily"
  | "menuSectionMore"
  | "menuHubPay"
  | "menuHubPlan"
  | "menuHubTrack"
  | "menuHubMoney"
  | "menuHubAccount"
  | "menuDescHubPay"
  | "menuDescHubPlan"
  | "menuDescHubTrack"
  | "menuDescHubMoney"
  | "menuDescHubAccount"
  | "menuDescBudgetView"
  | "menuDescBudgetMenu"
  | "menuHubPayTitle"
  | "menuHubPlanTitle"
  | "menuHubTrackTitle"
  | "menuHubMoneyTitle"
  | "menuHubAccountTitle"
  | "hubChoiceAck"
  | "menuSectionBills"
  | "menuSectionMorePay"
  | "budgetCategoryLineV2"
  | "spendingSummaryCard"
  | "mainMenuRow2"
  | "getStarted"
  | "menuSectionServices"
  | "menuDescSell"
  | "menuDescElectricity"
  | "menuDescBuyAirtime"
  | "menuDescData"
  | "menuDescFund"
  | "menuDescExam"
  | "menuDescSpending"
  | "menuDescHistory"
  | "menuDescVerify"
  | "menuDescHelp"
  | "menuDescLanguage"
  | "menuDescMainMenu"
  | "buyElectricityShort"
  | "onboardingWelcomeTitle"
  | "onboardingWelcomePersonal"
  | "onboardingWelcomeGeneric"
  | "onboardingWelcomeBusiness"
  | "onboardingWelcomeBusinessGeneric"
  | "onboardingAccountTypeTitle"
  | "onboardingAccountTypeBody"
  | "onboardingAccountPersonal"
  | "onboardingAccountBusiness"
  | "accountTypeSet"
  | "accountTypeSwitchTitle"
  | "accountTypeSwitchBody"
  | "changeAccountType"
  | "menuDescAccountType"
  | "openBusinessAccount"
  | "menuDescOpenBusiness"
  | "openBusinessAccountBody"
  | "openBusinessAccountConfirm"
  | "businessAccountOpened"
  | "businessAccountReadyWithBank"
  | "businessAccountNeedsKyc"
  | "businessAccountContactlessOnly"
  | "businessAccountAlreadyOpen"
  | "onboardingNext"
  | "onboardingConsentTitle"
  | "onboardingConsentBody"
  | "onboardingTrustFooter"
  | "onboardingConsentDisclaimer"
  | "onboardingReview"
  | "onboardingLegalSection"
  | "onboardingTermsRow"
  | "onboardingPrivacyRow"
  | "menuDescTerms"
  | "menuDescPrivacy"
  | "menuDescAgreeContinue"
  | "onboardingContinue"
  | "onboardingLegalLinks"
  | "onboardingPrivacyLink"
  | "trustFooter"
  | "tip"
  | "navigationHint"
  | "navigationPrompt"
  | "walletBalance"
  | "servicesOptions"
  | "servicesMenu"
  | "moreOptions"
  | "supportOptions"
  | "moreOptionsMenu"
  | "supportMenu"
  | "backToMenu"
  | "menuExpandHint"
  | "buyElectricity"
  | "checkBalance"
  | "fundWallet"
  | "history"
  | "help"
  | "changeLanguage"
  | "cancel"
  | "prepaid"
  | "postpaid"
  | "selectDisco"
  | "chooseDisco"
  | "selectDiscoHint"
  | "invalidDisco"
  | "meterTypePrompt"
  | "enterMeter"
  | "enterMeterAgain"
  | "invalidMeter"
  | "verifyingMeter"
  | "meterVerified"
  | "yesContinue"
  | "reenterMeter"
  | "confirmMeter"
  | "enterAmount"
  | "orChoose"
  | "customAmount"
  | "minimumAmount"
  | "orderSummary"
  | "payFromWallet"
  | "payFromHouseWallet"
  | "payTransfer"
  | "payViaTransfer"
  | "fundWalletFirst"
  | "canPayFromWallet"
  | "canPayFromHouseWallet"
  | "householdWalletShort"
  | "insufficientWallet"
  | "choosePayment"
  | "processing"
  | "waitingTransfer"
  | "orderProcessing"
  | "cancelled"
  | "errorGeneric"
  | "helpText"
  | "balanceMessage"
  | "noTransactions"
  | "recentTransactions"
  | "settingUpWallet"
  | "walletSetupFailed"
  | "fundWalletTitle"
  | "fundWalletBody"
  | "payTransferTitle"
  | "payTransferBody"
  | "insufficientBalance"
  | "paymentFailed"
  | "allSetOrder"
  | "selectLanguage"
  | "languageChanged"
  | "name"
  | "address"
  | "type"
  | "amount"
  | "customer"
  | "tokenDelivered"
  | "billSuccess"
  | "transactionError"
  | "failedVendRefund"
  | "failedVendPending"
  | "paymentReceived"
  | "walletFunded"
  | "meterVerificationFailed"
  | "confirmOrReenter"
  | "selectPrepaidPostpaid"
  | "gotItBuyElectricity"
  | "electricityFlowHeader"
  | "electricityFlowBody"
  | "electricityFlowFooter"
  | "electricityFlowCta"
  | "electricityFlowInvalid"
  | "prepaidOrPostpaid"
  | "chooseAmount"
  | "wrongMeter"
  | "buyAirtime"
  | "buyData"
  | "selectTelcoAirtime"
  | "selectTelcoData"
  | "chooseNetwork"
  | "selectTelcoHint"
  | "invalidTelco"
  | "enterRecipientPhone"
  | "enterRecipientPhoneHint"
  | "useMyNumber"
  | "invalidPhone"
  | "enterAirtimeAmount"
  | "loadingDataPlans"
  | "dataPlansUnavailable"
  | "selectDataPlan"
  | "choosePlan"
  | "selectDataPlanHint"
  | "invalidDataPlan"
  | "airtimeOrderSummary"
  | "dataOrderSummary"
  | "airtimeDelivered"
  | "dataDelivered"
  | "buyEducation"
  | "servicesMenuMore"
  | "selectEducationExam"
  | "chooseExam"
  | "selectEducationHint"
  | "invalidEducationExam"
  | "loadingEducationPlans"
  | "educationPlansUnavailable"
  | "selectEducationPlan"
  | "selectEducationPlanHint"
  | "invalidEducationPlan"
  | "enterJambProfile"
  | "enterJambProfileHint"
  | "verifyingJambProfile"
  | "jambProfileVerified"
  | "jambProfileFailed"
  | "confirmJambProfile"
  | "educationOrderSummary"
  | "educationDelivered"
  | "payWithLink"
  | "payNow"
  | "payLinkTitle"
  | "payLinkBody"
  | "payLinkQrCaption"
  | "walletFirstHint"
  | "mySpending"
  | "spendingSummary"
  | "noSpendingThisMonth"
  | "spendingRecommendationUp"
  | "spendingRecommendationData"
  | "spendingRecommendationAirtime"
  | "budgetPlanner"
  | "menuDescBudget"
  | "budgetMenuPrompt"
  | "budgetViewAction"
  | "budgetSetAction"
  | "budgetUpdateAction"
  | "budgetUseLastAction"
  | "budgetSaveAction"
  | "budgetStartOverAction"
  | "budgetSkipCategory"
  | "budgetEnterCategory"
  | "budgetCustomHint"
  | "budgetInvalidAmount"
  | "budgetNotSet"
  | "budgetSummary"
  | "budgetCategoryLine"
  | "budgetConfirmSummary"
  | "budgetConfirmLine"
  | "budgetSaved"
  | "budgetNoLastMonth"
  | "budgetNothingSet"
  | "budgetCategoryElectricity"
  | "budgetCategoryAirtime"
  | "budgetCategoryData"
  | "budgetCategoryEducation"
  | "budgetOrderHintOk"
  | "budgetOrderHintOver"
  | "budgetUseLastDesc"
  | "budgetSectionPersonal"
  | "budgetSectionFamily"
  | "budgetRemindersDesc"
  | "budgetRemindersOnAction"
  | "budgetRemindersOffAction"
  | "budgetRemindersEnabled"
  | "budgetRemindersDisabled"
  | "budgetWeeklyReminder"
  | "budgetWeeklyNoBudget"
  | "budgetWeeklyOnTrack"
  | "budgetWeeklyWarnLine"
  | "budgetWeeklyOverLine"
  | "budgetWeeklyPrompt"
  | "budgetTierPrompt"
  | "budgetTierSection"
  | "budgetTierFlex"
  | "budgetTierFlexDesc"
  | "budgetTierZero"
  | "budgetTierZeroDesc"
  | "budgetTierCustom"
  | "budgetTierCustomDesc"
  | "budgetEnvelopeNeeds"
  | "budgetEnvelopeWants"
  | "budgetEnvelopeSavings"
  | "budgetEnterEnvelope"
  | "budgetCustomizeEnvelopes"
  | "budgetConfirmHint"
  | "budgetIwuloServicesHeader"
  | "budgetIwuloServicesHint"
  | "budgetLedgerHint"
  | "budgetEnterIncome"
  | "budgetIncomePresets"
  | "budgetIncomePresetDesc"
  | "budgetIncomeCustomHint"
  | "budgetInvalidIncome"
  | "budgetFlexPreview"
  | "budgetAdjustBillsAction"
  | "budgetTierSummary"
  | "budgetZeroRemaining"
  | "budgetZeroWantsPrompt"
  | "budgetTierZeroWantsDesc"
  | "budgetZeroUnbalanced"
  | "budgetSavingsGoalSet"
  | "budgetExpenseLogged"
  | "budgetExpenseOver"
  | "budgetSalarySavingsNotice"
  | "menuDescBudgetCoach"
  | "budgetPlannerPrompt"
  | "budgetCoachScopePersonal"
  | "budgetCoachScopeHousehold"
  | "budgetCoachIntro"
  | "budgetCoachGoalPrompt"
  | "budgetCoachGoalSection"
  | "budgetCoachGoalSave"
  | "budgetCoachGoalSaveDesc"
  | "budgetCoachGoalCut"
  | "budgetCoachGoalCutDesc"
  | "budgetCoachGoalEmergency"
  | "budgetCoachGoalEmergencyDesc"
  | "budgetCoachGoalTrack"
  | "budgetCoachGoalTrackDesc"
  | "budgetCoachFixedPrompt"
  | "budgetCoachNotesPrompt"
  | "budgetCoachSkipNotes"
  | "budgetCoachThinking"
  | "budgetCoachProposal"
  | "budgetCoachLooksGood"
  | "budgetCoachAdjustNeeds"
  | "budgetCoachAdjustWants"
  | "budgetCoachAdjustSavings"
  | "budgetCoachTweakFooter"
  | "budgetCoachTweakPrompt"
  | "budgetEnvelopeNeedsShort"
  | "budgetEnvelopeWantsShort"
  | "budgetEnvelopeSavingsShort"
  | "budgetEnvelopeProgressLine"
  | "budgetEnvelopeSummaryHeader"
  | "householdBudgetSummaryV2"
  | "householdMemberSpendHeader"
  | "householdSection"
  | "householdMenuDesc"
  | "householdIntro"
  | "householdMenuPrompt"
  | "householdCreateAction"
  | "householdCreateDesc"
  | "householdJoinAction"
  | "householdJoinDesc"
  | "householdViewAction"
  | "householdInviteAction"
  | "householdInviteDesc"
  | "householdSetBudgetAction"
  | "householdSetBudgetDesc"
  | "householdLeaveAction"
  | "householdLeaveDesc"
  | "householdRenameAction"
  | "householdRenameDesc"
  | "householdBackAction"
  | "householdEnterName"
  | "householdNameSuggestions"
  | "householdEnterCode"
  | "householdCreated"
  | "householdRenamed"
  | "householdRenamePrompt"
  | "householdRenameNeedAdmin"
  | "householdJoined"
  | "householdInviteMessage"
  | "householdInviteShareHint"
  | "householdInviteShareCta"
  | "householdAdminOnly"
  | "householdLeft"
  | "householdAdminLeaveBlocked"
  | "householdTransferAction"
  | "householdTransferDesc"
  | "householdTransferPrompt"
  | "householdTransferMakeAdmin"
  | "householdTransferNoMembers"
  | "householdTransferred"
  | "householdTransferReceived"
  | "householdTransferFailed"
  | "householdContributeAction"
  | "householdContributeDesc"
  | "householdContributePrompt"
  | "householdContributeNoneYet"
  | "householdContributeLine"
  | "householdContributeInvalid"
  | "householdContributeSaved"
  | "householdContributePartner"
  | "householdContributeNeedFunds"
  | "householdWalletHome"
  | "householdWalletStart"
  | "householdWalletAddAction"
  | "householdWalletPayAction"
  | "householdWalletMoreAction"
  | "householdWalletBalanceLine"
  | "householdWalletPaidPartner"
  | "householdBillsAction"
  | "householdBillsDesc"
  | "householdBillsHeader"
  | "householdBillsNone"
  | "householdBillsLine"
  | "householdBillsPrompt"
  | "householdBillAddAction"
  | "householdBillEnterLabel"
  | "householdBillEnterDueDay"
  | "householdBillInvalidDueDay"
  | "householdBillAssignPrompt"
  | "householdBillAssignMe"
  | "householdBillAssignMeDesc"
  | "householdBillAssignThem"
  | "householdBillCreated"
  | "householdBillCreateFailed"
  | "householdBillAssignedToYou"
  | "householdBillDueReminder"
  | "householdBillDuePrompt"
  | "householdNotMember"
  | "householdAlreadyMember"
  | "householdInvalidCode"
  | "householdBudgetNotSet"
  | "householdBudgetSummary"
  | "householdMemberSpendLine"
  | "householdNoMemberSpend"
  | "householdBudgetConfirmHeading"
  | "householdBudgetSaved"
  | "householdOrderHintOk"
  | "householdOrderHintOver"
  | "nudgeElectricityDue"
  | "nudgeAirtimeDue"
  | "nudgeWalletLow"
  | "nudgeSpendTipUp"
  | "nudgeEnvelopeOverspend"
  | "nudgeGoalCheckin"
  | "nudgeLedgerQuiet"
  | "budgetGoalProgress"
  | "moneyPictureHeader"
  | "moneyPictureBills"
  | "moneyPictureLedger"
  | "moneyPictureLedgerHint"
  | "moneyPictureCombined"
  | "moneyPictureNoBudget"
  | "aiLogExpenseHint"
  | "marketingOptOutConfirm"
  | "verifyAccount"
  | "kycFlowTitle"
  | "kycTrustFooter"
  | "kycIntro"
  | "kycEnterBvn"
  | "kycInvalidBvn"
  | "kycVerifyingBvn"
  | "kycBvnFailed"
  | "kycPhoneMismatch"
  | "kycEnterDob"
  | "kycDobMismatch"
  | "kycConfirmIdentity"
  | "kycYesThatsMe"
  | "kycNotMe"
  | "kycConfirmPrompt"
  | "kycPhoneVerified"
  | "kycLinkBankPrompt"
  | "selectBank"
  | "chooseBank"
  | "otherBanks"
  | "selectBankHint"
  | "invalidBank"
  | "kycEnterAccount"
  | "kycInvalidAccount"
  | "kycVerifyingBank"
  | "kycBankMismatch"
  | "kycBankFailed"
  | "kycComplete"
  | "kycAlreadyVerified"
  | "kycCancelled"
  | "kycRequiredForWallet"
  | "kycWalletLimitReached"
  | "kycStatusNone"
  | "kycStatusSummary"
  | "kycEnterBvnForBank"
  | "buySupermarket"
  | "menuDescSupermarket"
  | "supermarketUnavailable"
  | "supermarketWelcome"
  | "supermarketBrowsePrompt"
  | "supermarketSearchPrompt"
  | "supermarketSearchResults"
  | "supermarketResultsHeader"
  | "supermarketAddHint"
  | "supermarketAdded"
  | "supermarketEmptyCart"
  | "supermarketCartHeader"
  | "supermarketCartTotal"
  | "supermarketCartActions"
  | "supermarketHelp"
  | "supermarketInvalidOption"
  | "supermarketInvalidAdd"
  | "supermarketNoProducts"
  | "supermarketNoResults"
  | "supermarketOutOfStock"
  | "supermarketOutOfStockItem"
  | "supermarketOrderSummary"
  | "supermarketDemoPay"
  | "supermarketHubTitle"
  | "supermarketHubListButton"
  | "supermarketBrowseTitle"
  | "supermarketBrowseListButton"
  | "supermarketSearchTitle"
  | "supermarketPickProduct"
  | "supermarketPickQty"
  | "supermarketProductDetail"
  | "supermarketQtyOther"
  | "supermarketEnterQty"
  | "supermarketCartRow"
  | "supermarketCartCleared"
  | "supermarketViewCart"
  | "supermarketKeepShopping"
  | "supermarketPayNow"
  | "supermarketAddMore"
  | "supermarketClearCart"
  | "supermarketNextPage"
  | "supermarketPrevPage"
  | "supermarketChooseAction"
  | "sellAirtime"
  | "selectSellTelco"
  | "selectSellTelcoHint"
  | "enterSellAirtimeAmount"
  | "airtimeSellDisabled"
  | "airtimeSellKycRequired"
  | "airtimeSellMinAmount"
  | "airtimeSellMaxAmount"
  | "airtimeSellDailyLimit"
  | "airtimeSellPendingOrder"
  | "airtimeSellQuote"
  | "payoutWallet"
  | "payoutBank"
  | "payoutBankCash"
  | "payoutBankCashDesc"
  | "payoutSpendBalance"
  | "payoutSpendBalanceDesc"
  | "payoutChooseDestination"
  | "airtimeSellChoosePayout"
  | "airtimeSellInstructions"
  | "airtimeSellConfirmSent"
  | "airtimeSent"
  | "airtimeSellTapSent"
  | "airtimeSellSubmitted"
  | "airtimeSellPaidWallet"
  | "airtimeSellBankPending"
  | "airtimeSellRejected"
  | "airtimeSellPaidBank"
  | "airtimeSellBankFailedWallet"
  | "collectPayment"
  | "menuDescCollect"
  | "collectEnterAmount"
  | "collectCustomAmountHint"
  | "collectInvalidAmount"
  | "collectMinAmount"
  | "collectQrCaption"
  | "collectCheckoutFallback"
  | "collectImageFallback"
  | "collectShareHint"
  | "collectNewAmount"
  | "collectCancelInvoice"
  | "collectKycRequired"
  | "collectPosTitle"
  | "collectPosCaption"
  | "collectPosAccount"
  | "collectPosPayLink"
  | "collectPosContactlessOnly"
  | "collectPosDvaUnavailable"
  | "collectPrintHint"
  | "collectResendCard"
  | "collectionPaid"
  | "collectionExpired"
  | "sellCrypto"
  | "menuDescCrypto"
  | "cryptoSelectNetwork"
  | "cryptoNetworkBep20"
  | "cryptoNetworkTrc20"
  | "cryptoEnterAmount"
  | "cryptoInvalidNetwork"
  | "cryptoInvalidAmount"
  | "cryptoConfirmQuote"
  | "cryptoPayoutIntro"
  | "cryptoPayoutBankDetail"
  | "cryptoPayoutSpendDetail"
  | "cryptoSpendNotConfigured"
  | "cryptoOfframpPaidSpend"
  | "cryptoDepositInstructions"
  | "cryptoDepositTag"
  | "cryptoDepositHint"
  | "cryptoTapConfirm"
  | "cryptoKycRequired"
  | "cryptoOfframpDisabled"
  | "cryptoOfframpProcessing"
  | "cryptoOfframpPaidBank"
  | "cryptoOfframpFailed"
  | "voiceProcessing"
  | "voiceHeard"
  | "voiceTranscriptionFailed"
  | "voiceDisabled"
  | "voiceTooLong"
  | "voiceConfirmPrompt"
  | "voiceConfirmDigit"
  | "voiceLowConfidence"
  | "voiceTryAgain"
  | "meterLabel"
  | "onboardingVoiceTip"
  | "buyGiftCard"
  | "menuDescGiftCard"
  | "loadingGiftCardBrands"
  | "selectGiftCardBrand"
  | "chooseGiftCard"
  | "selectGiftCardBrandHint"
  | "invalidGiftCardBrand"
  | "loadingGiftCardPlans"
  | "giftCardsUnavailable"
  | "giftCardPlansUnavailable"
  | "selectGiftCardPlan"
  | "chooseGiftCardPlan"
  | "selectGiftCardPlanHint"
  | "invalidGiftCardPlan"
  | "giftCardOrderSummary"
  | "giftCardDelivered"
  | "shipParcel"
  | "menuDescShip"
  | "shipDisabled"
  | "shipSelectSize"
  | "shipChooseSize"
  | "shipInvalidSize"
  | "shipEnterPickup"
  | "shipEnterDropoff"
  | "shipInvalidAddress"
  | "shipLocationPinned"
  | "shipLocationApprox"
  | "shipQuoteFailed"
  | "shipQuoteSummary"
  | "shipProcessing"
  | "shipBookingConfirmed"
  | "shipRiderAssigned"
  | "shipNoRiderNearby"
  | "shipStatusPickedUp"
  | "shipStatusInTransit"
  | "shipStatusDelivered"
  | "riderApplyReceived"
  | "riderStatusNone"
  | "riderStatusSummary"
  | "riderOnline"
  | "riderOffline"
  | "riderNever"
  | "riderOfflineSet"
  | "riderNotApproved"
  | "riderShareLocation"
  | "riderNeedLocationPin"
  | "riderOnlineSet"
  | "riderDispatchOffer"
  | "bookFlight"
  | "menuDescFlight"
  | "flightDisabled"
  | "flightSelectRoute"
  | "flightChooseRoute"
  | "flightInvalidRoute"
  | "flightEnterDate"
  | "flightDateTomorrow"
  | "flightDateNextWeek"
  | "flightDateHint"
  | "flightInvalidDate"
  | "flightSearching"
  | "flightSearchFailed"
  | "flightNoOffers"
  | "flightSelectOffer"
  | "flightChooseOffer"
  | "flightInvalidOffer"
  | "flightEnterPassenger"
  | "flightInvalidPassenger"
  | "flightQuoteSummary"
  | "flightProcessing"
  | "flightTicketConfirmed"
  | "flightBookingFailed"
  | "householdExpenseFoundTitle"
  | "householdExpenseCardBody"
  | "householdExpenseCardHint"
  | "householdExpenseAddAction"
  | "householdExpenseEditAction"
  | "householdExpenseIgnoreAction"
  | "householdExpenseToggleShared"
  | "householdExpenseToggleShareThis"
  | "householdExpenseTogglePrivate"
  | "householdExpenseTogglePrivateThis"
  | "householdExpenseAdded"
  | "householdExpenseIgnored"
  | "householdExpensePromptEditAmount"
  | "householdExpensePromptEditCategory"
  | "householdExpenseUpdated"
  | "householdExpenseNeedHousehold"
  | "householdExpenseNotFound"
  | "householdExpenseVisibilityShared"
  | "householdExpenseVisibilityPrivate"
  | "householdLedgerHeader"
  | "householdLedgerRow"
  | "householdLedgerEmpty"
  | "householdLedgerFooter"
  | "householdPartnerNotified"
  | "householdPartnerPaid"
  | "householdLedgerAction"
  | "householdLedgerActionDesc";

type Catalog = Record<MessageKey, string>;

const en: Catalog = {
  welcome:
    "Welcome to *iwulo* ⚡\n\nBuy electricity tokens and pay bills for all Nigerian DISCOs directly on WhatsApp.",
  welcomePersonal:
    "Hello *{name}*! 👋\n\n*iwulo* — your family finance assistant on WhatsApp.\n\nBudget together · log any expense · pay bills when you need\n\n💳 Wallet · *{balance}*",
  welcomeGeneric:
    "Hello! 👋\n\n*iwulo* — your family finance assistant on WhatsApp.\n\nBudget together · log any expense · pay bills when you need\n\n💳 Wallet · *{balance}*",
  whatWouldYouLike: "What would you like to do today? Pick an option below.",
  mainMenuHeaderPersonal: "Hello *{name}*",
  mainMenuHeaderGeneric: "Hello",
  mainMenuTagline: "House wallet for family bills",
  mainMenuTaglineBusiness: "Your family finance assistant on WhatsApp",
  mainMenuPrompt: "What would you like to do?",
  menuSectionPay: "Pay",
  menuSectionPlan: "Plan",
  menuSectionTrack: "Track",
  menuSectionWallet: "Wallet & account",
  menuSectionBusiness: "Business",
  menuSectionMoney: "Family money",
  menuSectionAccount: "Account",
  menuSectionBudget: "Budget",
  menuSectionFamily: "Family",
  menuSectionMore: "More",
  menuHubPay: "More bills",
  menuHubPlan: "Family money",
  menuHubTrack: "Family money",
  menuHubMoney: "Family money",
  menuHubAccount: "Account",
  menuDescHubPay: "Data, education & more services",
  menuDescHubPlan: "Budget, household & shared ledger",
  menuDescHubTrack: "Budget, household & shared ledger",
  menuDescHubMoney: "Budget, household & shared ledger",
  menuDescHubAccount: "Verify, help & language",
  menuDescBudgetView: "Income · needs · wants · savings",
  menuDescBudgetMenu: "Reminders & household tools",
  menuHubPayTitle: "*Pay & services*\n\nUse iwulo to pay bills and move money:",
  menuHubPlanTitle: "*Family money*\n\nYour budget and household ledger:",
  menuHubTrackTitle: "*Family money*\n\nYour budget and household ledger:",
  menuHubMoneyTitle: "*Family money*\n\nPlan together. Log any expense. Stay on track.",
  menuHubAccountTitle: "*Account*\n\nWallet, verification and support:",
  hubChoiceAck: "*{choice}*",
  menuSectionBills: "Popular bills",
  menuSectionMorePay: "More services",
  budgetCategoryLineV2: "{row}",
  spendingSummaryCard:
    "*Spending — {month}*\n\n{rows}\n\n*Total · {total}*",
  mainMenuRow2: "More:",
  getStarted: "Get started",
  menuSectionServices: "Services",
  menuDescSell: "Airtime → bank or iwulo spend",
  menuDescElectricity: "Prepaid token or bill",
  menuDescBuyAirtime: "Top up any number",
  menuDescData: "Data bundles",
  menuDescFund: "Add money to wallet",
  menuDescExam: "WAEC and JAMB PINs",
  menuDescSpending: "This month's totals",
  menuDescHistory: "Past transactions & receipts",
  menuDescVerify: "BVN and bank link",
  menuDescHelp: "How iwulo works",
  menuDescLanguage: "Change language",
  menuDescMainMenu: "Back to main menu",
  buyElectricityShort: "Electricity",
  onboardingWelcomeTitle: "Complete onboarding",
  onboardingWelcomePersonal:
    "Hello *{name}*! Welcome to *iwulo*.\n\nYour *family finance assistant* on WhatsApp:\n• *Budget* — needs · wants · savings\n• *Household* — log expenses together\n• *Pay* — bills & services when you need\n\n_{voiceTip}_",
  onboardingWelcomeGeneric:
    "Welcome to *iwulo*.\n\nYour *family finance assistant* on WhatsApp:\n• *Budget* — needs · wants · savings\n• *Household* — log expenses together\n• *Pay* — bills & services when you need\n\n_{voiceTip}_",
  onboardingWelcomeBusiness:
    "Hello *{name}*! Welcome to *iwulo*.\n\nYour *family finance assistant* on WhatsApp:\n• *Budget* — needs · wants · savings\n• *Household* — log expenses together\n• *Pay* — bills & services when you need\n\n_{voiceTip}_",
  onboardingWelcomeBusinessGeneric:
    "Welcome to *iwulo*.\n\nYour *family finance assistant* on WhatsApp:\n• *Budget* — needs · wants · savings\n• *Household* — log expenses together\n• *Pay* — bills & services when you need\n\n_{voiceTip}_",
  onboardingAccountTypeTitle: "Choose account type",
  onboardingAccountTypeBody:
    "How will you use iwulo?\n\n*Personal* — family budget, household ledger, bills",
  onboardingAccountPersonal: "Personal",
  onboardingAccountBusiness: "Business",
  accountTypeSet: "Account set to *{type}*.",
  accountTypeSwitchTitle: "Switch account type",
  accountTypeSwitchBody: "Choose how you want to use iwulo going forward.",
  changeAccountType: "Account type",
  menuDescAccountType: "Personal or business",
  openBusinessAccount: "Open business account",
  menuDescOpenBusiness: "Collect payments & POS",
  openBusinessAccountBody:
    "*Open a business account*\n\nAccept contactless payments — no POS machine needed. Get a scannable QR; customers pay with card, USSD, or bank on their phone.",
  openBusinessAccountConfirm: "Yes, open business",
  businessAccountOpened: "Your *business account* is active. Tap *Collect payment* to get your contactless POS QR.",
  businessAccountReadyWithBank:
    "Your *business account* is active.\n\n*{bank}*\nAccount: *{account}*\nName: {name}\n\nCustomers can transfer here or pay contactlessly. Tap *Collect payment* for your POS QR.",
  businessAccountNeedsKyc:
    "Your *business account* is registered. Verify your identity next — we'll assign your settlement bank account automatically.",
  businessAccountContactlessOnly:
    "Your *business account* is active. Contactless POS is ready; we're still setting up your bank account. Tap *Collect payment* to get your QR.",
  businessAccountAlreadyOpen: "You already have a business account. Tap *Collect payment* to get paid.",
  onboardingNext: "Next",
  onboardingConsentTitle: "Complete onboarding",
  onboardingConsentBody:
    "iwulo works with *licensed payment partners* (including CBN-licensed institutions via Paystack) and regulated utility providers. Transactions are wallet-secured, protected by multiple layers of security, and your data is handled in line with NDPC requirements.",
  onboardingTrustFooter: "iwulo — secure bills & payments on WhatsApp.",
  onboardingConsentDisclaimer:
    "By tapping *Continue*, you agree to our Terms of Service and Privacy Policy.",
  onboardingReview: "Review",
  onboardingLegalSection: "Legal",
  onboardingTermsRow: "Terms of Service",
  onboardingPrivacyRow: "Privacy Policy",
  menuDescTerms: "Read our terms",
  menuDescPrivacy: "Read our privacy policy",
  menuDescAgreeContinue: "Agree and get started",
  onboardingContinue: "Continue",
  onboardingLegalLinks: "Terms: {termsUrl}\nPrivacy: {privacyUrl}",
  onboardingPrivacyLink: "Privacy Policy: {privacyUrl}",
  trustFooter: "Managed by iwulo. Secure payments on WhatsApp.",
  tip: 'Type *menu* anytime — or say *pay*, *plan*, or *track*. Voice works too: "Buy ₦5000 IKEDC prepaid 04212345678"',
  navigationHint: "Type *menu* or *cancel*.",
  navigationPrompt: "Type *menu* to go back.",
  walletBalance: "Wallet balance: *{balance}*",
  servicesOptions: "Buy Services",
  servicesMenu: "Buy electricity, airtime, data & exams:",
  moreOptions: "More",
  supportOptions: "Help",
  moreOptionsMenu: "Account & extras:",
  supportMenu: "Settings",
  backToMenu: "Main Menu",
  menuExpandHint: "More:",
  buyElectricity: "Buy Electricity",
  checkBalance: "Check Balance",
  fundWallet: "Fund Wallet",
  history: "History",
  help: "Help",
  changeLanguage: "Language",
  cancel: "Cancel",
  prepaid: "Prepaid",
  postpaid: "Postpaid",
  selectDisco: "Choose your DISCO:",
  chooseDisco: "Choose DISCO",
  selectDiscoHint: "Pick from the list or type e.g. IKEDC.",
  invalidDisco: "Invalid DISCO. Try again.",
  meterTypePrompt: "Prepaid or postpaid?",
  enterMeter: "Enter your *{meterType}* meter number ({disco}):",
  enterMeterAgain: "Please enter your meter number again, or tap Cancel.",
  invalidMeter: "Invalid meter number. Please enter a valid meter number.",
  verifyingMeter: "Verifying meter number...",
  meterVerified: "*Meter Verified*\n\nName: {name}\nDISCO: {disco}\nMeter: {meter}\nType: {type}{address}",
  yesContinue: "Yes, Continue",
  reenterMeter: "Re-enter Meter",
  confirmMeter: "Please confirm or re-enter your meter number.",
  enterAmount: "How much electricity do you want to {action}?",
  orChoose: "Or choose:",
  customAmount: "Custom Amount",
  minimumAmount: "Minimum amount is ₦100. Please enter a valid amount.",
  orderSummary: "*Order Summary*\n\nDISCO: {disco}\nMeter: {meter}\nCustomer: {customer}\nType: {type}\nAmount: *{amount}*\n\nWallet balance: {balance}",
  payFromWallet: "Pay from Wallet",
  payFromHouseWallet: "House wallet",
  payWithLink: "Pay with card",
  payNow: "Pay with card",
  payLinkTitle: "*Pay {amount}*",
  payLinkBody:
    "Tap the link below to pay with card, USSD, or bank on your phone:\n\n{url}\n\nYour order delivers automatically once payment confirms.",
  payLinkQrCaption:
    "Scan this QR with your camera or bank app — pay contactlessly with card, USSD, or bank. No ATM needed.",
  payTransfer: "Bank Transfer",
  payViaTransfer: "Pay via Transfer",
  fundWalletFirst: "Fund wallet",
  canPayFromWallet: "\n\nPay instantly from wallet, or transfer the exact amount from your bank app.",
  canPayFromHouseWallet:
    "\n\nHouse wallet: *{house}*. Pay from the family pot.",
  householdWalletShort:
    "\n\nHouse wallet: *{house}* — not enough for this bill. Add money, or pay from your wallet.",
  insufficientWallet:
    "\n\nWallet balance is short. *Pay via Transfer* (exact amount) or tap *Pay with card* for card/USSD.",
  walletFirstHint: "Fund your wallet for one-tap checkout next time.",
  choosePayment: "Please choose a payment method.",
  processing: "Processing your electricity purchase...",
  waitingTransfer:
    "Waiting for your payment. Once confirmed, we'll notify you automatically.\n\nType *menu* to go back, or *cancel* to start over.",
  orderProcessing: "Your order is being processed. Please wait...",
  cancelled: "Cancelled.",
  errorGeneric: "Something went wrong. Type *menu* or *help*.",
  helpText:
    "*iwulo* — family finance on WhatsApp\n\n• *Budget* — needs · wants · savings for your household\n• *Household* — forward expenses or type `log ₦X` to track together\n• *Pay* — electricity, airtime, data & more when you need\n• *Fund Wallet* — optional one-tap balance\n\nType *menu* anytime · *help* for this guide",
  balanceMessage: "Your wallet balance is *{balance}*.",
  noTransactions: "No electricity transactions yet.",
  recentTransactions: "*Recent Transactions*\n\n{lines}",
  settingUpWallet: "Setting up your wallet account...",
  walletSetupFailed: "Could not set up wallet account. Please try again later or contact support.",
  fundWalletTitle: "*Fund Your Wallet*",
  fundWalletBody:
    "Transfer any amount to:\n\nBank: *{bank}*\nAccount: *{account}*\n\nFunds are credited automatically. Minimum electricity purchase is ₦100.\n\nAfter funding, tap *Buy Electricity* to continue.",
  payTransferTitle: "*Pay {amount} via Bank Transfer*",
  payTransferBody:
    "Bank: *{bank}*\nAccount: *{account}*\n\nTransfer the *exact amount* from your banking app. Your token will be delivered automatically once payment is confirmed.\n\nRef: {ref}\n\nThis account expires in 30 minutes.",
  insufficientBalance: "Insufficient wallet balance.",
  paymentFailed: "Payment failed. Insufficient wallet balance.",
  allSetOrder:
    "All set! Here's your order:\n\nDISCO: {disco}\nMeter: {meter}\nCustomer: {customer}\nAmount: *{amount}*",
  selectLanguage: "Choose your preferred language / Yàn èdè rẹ / Họrọ asụsụ gị / Zaɓi harshenka:",
  languageChanged: "Language updated to *{language}* ✅",
  name: "Name",
  address: "Address",
  type: "Type",
  amount: "Amount",
  customer: "Customer",
  tokenDelivered:
    "*Electricity Token Delivered* ⚡\n\nDISCO: {disco}\nMeter: {meter}\nAmount: {amount}{units}\n*Token:*\n{token}\n\nRef: {ref}\n\nDial *100# on your meter to load token.",
  billSuccess:
    "*Bill Payment Successful* ✅\n\nDISCO: {disco}\nMeter: {meter}\nCustomer: {customer}\nAmount: {amount}\n\nRef: {ref}\n\nThank you for using iwulo!",
  transactionError: "Transaction error: missing order details. Contact support.",
  failedVendRefund: "Token delivery failed. *{amount}* has been refunded to your wallet.\n\nRef: {ref}",
  failedVendPending:
    "We received your payment but couldn't deliver your {type} yet.\n\nRef: {ref}\n\nOur team has been notified and will resolve this shortly.",
  paymentReceived: "Payment received! Processing your electricity purchase...",
  walletFunded:
    "*Wallet Funded* ✅\n\nAmount: {amount}\nNew balance: *{balance}*\n\nYou can now buy electricity instantly from your wallet.",
  meterVerificationFailed: "Meter verification failed.",
  confirmOrReenter: "Please confirm or re-enter your meter number.",
  selectPrepaidPostpaid: "Please select prepaid or postpaid.",
  gotItBuyElectricity: "Got it — you want to buy electricity. Which DISCO are you on?",
  electricityFlowHeader: "Buy electricity",
  electricityFlowBody: "Fill in your DISCO, meter type, meter number, and amount in one form.",
  electricityFlowFooter: "Token is delivered here after payment",
  electricityFlowCta: "Buy token",
  electricityFlowInvalid: "That form response was incomplete. Please try again.",
  prepaidOrPostpaid: "{disco} — prepaid or postpaid meter?",
  chooseAmount: "Choose Amount",
  wrongMeter: "Wrong Meter",
  buyAirtime: "Buy Airtime",
  buyData: "Buy Data",
  selectTelcoAirtime: "Select network for airtime:",
  selectTelcoData: "Select network for data bundle:",
  chooseNetwork: "Choose Network",
  selectTelcoHint: "Please pick a network from the list (MTN, Glo, Airtel, 9mobile).",
  invalidTelco: "Invalid network. Please try again.",
  enterRecipientPhone: "Which phone number should receive this?",
  enterRecipientPhoneHint: "Tap *Use My Number* or type the phone number (e.g. 08062840136).",
  useMyNumber: "Use My Number",
  invalidPhone: "Invalid phone number. Use a Nigerian number like 080XXXXXXXX.",
  enterAirtimeAmount: "How much airtime do you want to buy?",
  loadingDataPlans: "Loading data plans...",
  dataPlansUnavailable: "Data plans are unavailable right now. Please try again later.",
  selectDataPlan: "Choose a data bundle:",
  choosePlan: "Choose Plan",
  selectDataPlanHint: "Please select a data plan from the list.",
  invalidDataPlan: "Invalid plan. Please select again.",
  airtimeOrderSummary:
    "*Airtime Order*\n\nNetwork: {telco}\nPhone: {phone}\nAmount: *{amount}*\n\nWallet balance: {balance}",
  dataOrderSummary:
    "*Data Order*\n\nNetwork: {telco}\nPhone: {phone}\nPlan: {plan}\nAmount: *{amount}*\n\nWallet balance: {balance}",
  airtimeDelivered:
    "*Airtime Sent* ✅\n\nNetwork: {telco}\nPhone: {phone}\nAmount: {amount}\n\nRef: {ref}\n\nThank you for using iwulo!",
  dataDelivered:
    "*Data Bundle Sent* ✅\n\nNetwork: {telco}\nPhone: {phone}\nPlan: {plan}\nAmount: {amount}\n\nRef: {ref}\n\nThank you for using iwulo!",
  buyEducation: "Exam PIN",
  servicesMenuMore: "More services:",
  selectEducationExam: "Select exam body:",
  chooseExam: "Choose exam",
  selectEducationHint: 'Pick WAEC or JAMB from the list, or type *waec* / *jamb*.',
  invalidEducationExam: "Invalid selection. Please choose from the list.",
  loadingEducationPlans: "Loading exam PIN plans...",
  educationPlansUnavailable: "Exam PIN plans are unavailable right now. Please try again later.",
  selectEducationPlan: "Select PIN type:",
  selectEducationPlanHint: "Please pick a plan from the list.",
  invalidEducationPlan: "Invalid plan. Please try again.",
  enterJambProfile: "Enter your *JAMB Profile ID* (from the JAMB portal):",
  enterJambProfileHint: "Profile ID must be at least 8 digits. Sandbox test ID: 0123456789",
  verifyingJambProfile: "Verifying JAMB Profile ID...",
  jambProfileVerified: "Profile verified ✅\n\nName: *{name}*\nProfile ID: {profileId}\n\nContinue to payment?",
  jambProfileFailed: "Could not verify that Profile ID. Check it on the JAMB portal and try again.",
  confirmJambProfile: "Profile ID *{profileId}* entered.\n\nContinue to payment?",
  educationOrderSummary:
    "*Order Summary*\n\nExam: {exam}\nPlan: {plan}\nAmount: *{amount}*\nWallet: {balance}{jambLine}",
  educationDelivered:
    "*Exam PIN Delivered* ✅\n\nExam: {exam}\nPlan: {plan}\nAmount: {amount}\n\n*PIN:* {pin}\n\nRef: {ref}\n\nThank you for using iwulo!",
  mySpending: "My Spending",
  spendingSummary:
    "*Your iwulo spending — {month}*\n\n⚡ Light: {electricity} ({elecCount})\n📱 Airtime: {airtime} ({airCount})\n📶 Data: {data} ({dataCount})\n🎓 Exams: {education} ({eduCount})\n\n*Total: {total}*",
  noSpendingThisMonth: "No purchases this month yet.",
  spendingRecommendationUp:
    "💡 Your spend is up {pct}% vs last month. Check *My Spending* anytime to stay on top of utility costs.",
  spendingRecommendationData:
    "💡 Airtime spend is up {pct}% — a data bundle might save you money on frequent top-ups.",
  spendingRecommendationAirtime:
    "💡 You buy electricity often but haven't tried airtime here — top up without leaving WhatsApp.",
  budgetPlanner: "Budget Planner",
  menuDescBudget: "AI coach — a plan built for you",
  menuDescBudgetCoach: "Answer a few questions — get a personal plan",
  budgetPlannerPrompt:
    "*Budget tools*\n\nView your plan, set a new one with the AI coach, or manage reminders.",
  budgetMenuPrompt:
    "*Family money*\n\nSet a life budget (needs · wants · savings). Log any expense. Pay bills on iwulo when it helps.",
  budgetCoachScopePersonal: "Setting your *personal* budget for *{month}*.",
  budgetCoachScopeHousehold: "Setting the *{name}* household budget for *{month}*.",
  budgetCoachIntro:
    "I'll ask a few quick questions, then build a budget that fits your life — not just iwulo bills.",
  budgetCoachGoalPrompt: "What's your main money goal this month?",
  budgetCoachGoalSection: "Pick one or type your own",
  budgetCoachGoalSave: "Save more",
  budgetCoachGoalSaveDesc: "Pay yourself first",
  budgetCoachGoalCut: "Cut overspending",
  budgetCoachGoalCutDesc: "Tighten wants & stay on track",
  budgetCoachGoalEmergency: "Emergency fund",
  budgetCoachGoalEmergencyDesc: "Build a safety buffer",
  budgetCoachGoalTrack: "Track together",
  budgetCoachGoalTrackDesc: "See where money goes",
  budgetCoachFixedPrompt:
    "What are your biggest *fixed costs* this month?\n\n(e.g. rent ₦450k, school fees, transport — one message is fine)",
  budgetCoachNotesPrompt:
    "Anything else I should know? (dependents, debt, irregular income)\n\nOr tap *Skip*.",
  budgetCoachSkipNotes: "Skip",
  budgetCoachThinking: "Building your plan…",
  budgetCoachProposal:
    "*Your budget*\n\nIncome *{income}*\n\n🟢 Needs *{needs}*\n🟡 Wants *{wants}*\n💰 Savings *{savings}*\n\n_{rationale}_",
  budgetCoachLooksGood: "Looks good",
  budgetCoachAdjustNeeds: "Adjust needs",
  budgetCoachAdjustWants: "Adjust wants",
  budgetCoachAdjustSavings: "Adjust savings",
  budgetCoachTweakFooter: "Want to change an envelope?",
  budgetCoachTweakPrompt: "Send the new amount for *{envelope}* (e.g. 120000).",
  budgetEnvelopeNeedsShort: "Needs",
  budgetEnvelopeWantsShort: "Wants",
  budgetEnvelopeSavingsShort: "Savings",
  budgetEnvelopeProgressLine: "• {label}: {spent} / {target} ({pct}%) · {remaining} left",
  budgetEnvelopeSummaryHeader: "*Budget — {month}*\nIncome *{income}*\n\n{lines}",
  householdBudgetSummaryV2: "*{name}* · {month}\n\n{body}",
  householdMemberSpendHeader: "*Paid via iwulo by member*",
  budgetViewAction: "View budget",
  budgetSetAction: "Set budget",
  budgetUpdateAction: "Update budget",
  budgetUseLastAction: "Copy last month",
  budgetSaveAction: "Save budget",
  budgetStartOverAction: "Start over",
  budgetSkipCategory: "Skip",
  budgetEnterCategory: "How much do you want to budget for *{category}* this month?",
  budgetCustomHint: "Type an amount in naira (e.g. 15000 or ₦15,000).",
  budgetInvalidAmount: "That amount isn't valid. Pick from the list or type a naira amount.",
  budgetNotSet:
    "No budget for *{month}* yet.\n\nTap *Set budget* — I'll ask a few questions and build a plan for you.",
  budgetSummary:
    "*Budget — {month}*\n\n{lines}\n\n──────────\n*Spent* · {totalSpent}\n*Planned* · {totalTarget}\n*Left* · {remaining}",
  budgetCategoryLine: "{emoji} {category}: {spent} / {target} ({pct}%)",
  budgetConfirmSummary: "*Confirm your budget — {month}*\n\n{lines}\n\n*Total planned:* {total}",
  budgetConfirmLine: "• {category}: {amount}",
  budgetSaved: "Budget saved ✅\n\nTotal envelopes: *{total}*",
  budgetNoLastMonth: "No completed purchases last month to copy. Set your budget manually.",
  budgetNothingSet: "You skipped every category. Set at least one amount to save a budget.",
  budgetCategoryElectricity: "Light",
  budgetCategoryAirtime: "Airtime",
  budgetCategoryData: "Data",
  budgetCategoryEducation: "Exams",
  budgetOrderHintOk:
    "📊 {category} budget: {spent} / {target}. After this payment: *{remaining}* left.",
  budgetOrderHintOver:
    "⚠️ {category} budget: {spent} / {target}. This payment would put you *{over}* over budget.",
  budgetUseLastDesc: "Use last month's spend as a template",
  budgetSectionPersonal: "Your budget",
  budgetSectionFamily: "Family & reminders",
  budgetRemindersDesc: "Weekly Monday check-in on WhatsApp",
  budgetRemindersOnAction: "Turn reminders on",
  budgetRemindersOffAction: "Turn reminders off",
  budgetRemindersEnabled: "Weekly budget reminders are *on* ✅",
  budgetRemindersDisabled: "Weekly budget reminders are *off*.",
  budgetWeeklyReminder:
    "*Weekly budget check — {month}*\n\nSpent: *{spent}* of *{target}*\nRemaining: *{remaining}*\n\n{alerts}",
  budgetWeeklyNoBudget: "Set a monthly budget to get weekly check-ins.",
  budgetWeeklyOnTrack: "You're on track across your budget categories.",
  budgetWeeklyWarnLine: "🟡 {category}: only *{remaining}* left",
  budgetWeeklyOverLine: "⚠️ {category}: *{spent}* spent (over *{target}*)",
  budgetWeeklyPrompt: "Tap below to review your budget.",
  budgetTierPrompt:
    "*Choose your budget style*\n\nBudget for *life* — rent, food, transport, everything — not just iwulo bills.\n\nFor most households we recommend *Easy 50/30/20*.",
  budgetTierSection: "Budget style",
  budgetTierFlex: "Easy 50/30/20",
  budgetTierFlexDesc: "Needs · wants · pay-yourself-first savings",
  budgetTierZero: "Zero-based",
  budgetTierZeroDesc: "Assign every naira — income minus expenses = 0",
  budgetTierCustom: "Custom envelopes",
  budgetTierCustomDesc: "Set your own needs, wants & savings",
  budgetEnvelopeNeeds: "Needs (rent, food, bills, transport…)",
  budgetEnvelopeWants: "Wants (fun, dining, shopping…)",
  budgetEnvelopeSavings: "Savings",
  budgetEnterEnvelope: "How much for *{envelope}* this month?",
  budgetCustomizeEnvelopes: "Customize amounts",
  budgetConfirmHint: "Pay bills on iwulo anytime — they're an extra tool, not your whole budget.",
  budgetIwuloServicesHeader: "*Paid via iwulo this month*",
  budgetIwuloServicesHint: "_Tip: pay light, airtime or data on iwulo — it'll show up here automatically._",
  budgetLedgerHint: "_Log any expense: forward a WhatsApp message or type `log ₦X for groceries`._",
  budgetEnterIncome: "What's your *monthly income*? (after tax, in naira)",
  budgetIncomePresets: "Common amounts",
  budgetIncomePresetDesc: "Tap or type your own amount",
  budgetIncomeCustomHint: "Type your monthly income in naira (e.g. 150000).",
  budgetInvalidIncome: "Enter a valid monthly income (at least ₦1,000).",
  budgetFlexPreview:
    "*Easy 50/30/20 plan*\n\nIncome: *{income}*\n\n🟢 Needs (50%): *{needs}*\n🟡 Wants (30%): *{wants}*\n💰 Savings (20%): *{savings}*\n\nCovers your whole life budget — groceries, rent, transport, everything. iwulo bill pay is optional.",
  budgetAdjustBillsAction: "Customize amounts",
  budgetTierSummary:
    "*{tier}* · Income *{income}*\nNeeds *{needs}* · Wants *{wants}* · Savings *{savings}*\nSpent via iwulo *{billSpent}*",
  budgetZeroRemaining: "Unassigned: *{remaining}*",
  budgetZeroWantsPrompt: "How much for *wants* (entertainment, dining)?\n\nUnassigned: *{remaining}*",
  budgetTierZeroWantsDesc: "30% of income is a common starting point",
  budgetZeroUnbalanced:
    "Zero-based budgets must balance.\n\nIncome: *{income}*\nAssigned: *{assigned}*\nDifference: *{diff}* — adjust your amounts.",
  budgetSavingsGoalSet:
    "💰 Pay-yourself-first: keep *{savings}* ready in your *iwulo wallet* this month so bills are one-tap when you need them.",
  budgetExpenseLogged:
    "📝 Logged *{amount}* under *{category}*. Remaining in category: *{remaining}*",
  budgetExpenseOver: "over by *{over}*",
  budgetSalarySavingsNotice:
    "💰 Big credit received (*{amount}*). Keep *{savings}* in your *iwulo wallet* for this month's bills — fund once, pay anytime.",
  householdSection: "House wallet",
  householdMenuDesc: "Add money · pay bills together",
  householdIntro:
    "*Household*\n\nCreate a household and invite family. Share a budget and expense ledger — any category, not just iwulo bills.",
  householdMenuPrompt: "*{name}*\nHouse wallet: *{wallet}*",
  householdCreateAction: "Create family",
  householdCreateDesc: "Start a new household",
  householdJoinAction: "Join family",
  householdJoinDesc: "Enter invite code",
  householdViewAction: "Family budget",
  householdInviteAction: "Share invite",
  householdInviteDesc: "Get your family code",
  householdSetBudgetAction: "Set family budget",
  householdSetBudgetDesc: "Admin only — monthly targets",
  householdLeaveAction: "Leave family",
  householdLeaveDesc: "Remove yourself",
  householdRenameAction: "Rename family",
  householdRenameDesc: "Change the household name",
  householdBackAction: "Family menu",
  householdEnterName:
    "What should we call your family?\n\nJust type it in chat — e.g. *rename it to Azike Family* or *Azike Family*.",
  householdNameSuggestions: "Or tap a suggestion:",
  householdEnterCode: "Enter your *6-character invite code* (or type *join CODE*).",
  householdCreated:
    "*Family created* ✅\n\nName: *{name}*\nInvite code: *{code}*\n\nShare the code so others can join from *Budget planner → Family budget*.",
  householdRenamed: "Done — your family is now *{name}* ✅",
  householdRenamePrompt:
    "What should we rename *{name}* to?\n\nType freely — e.g. *Azike Family* or *call it Azike Family*.",
  householdRenameNeedAdmin: "Only the family admin can rename the household.",
  householdJoined: "You joined *{name}* ✅\n\nYour spending now counts toward the family budget.",
  householdInviteMessage:
    "*Invite to {name}*\n\nCode: *{code}*\n\nTap *Share on WhatsApp* → pick a family contact. They get a join link tied to their WhatsApp number.",
  householdInviteShareHint:
    "Pick the person from your WhatsApp contacts so their number is linked to this family.",
  householdInviteShareCta: "Share on WhatsApp",
  householdAdminOnly: "Only the family admin can set the shared budget.",
  householdLeft: "You left the family budget group.",
  householdAdminLeaveBlocked:
    "You're the admin with other members still in the group. Transfer admin to someone else first — pick a member below.",
  householdTransferAction: "Transfer admin",
  householdTransferDesc: "Make another member the admin",
  householdTransferPrompt: "Who should become the new family admin?",
  householdTransferMakeAdmin: "Make admin",
  householdTransferNoMembers: "Add another member before transferring admin.",
  householdTransferred: "Done — *{name}* is now the family admin ✅",
  householdTransferReceived: "You're now the admin of *{name}* on iwulo.",
  householdTransferFailed: "Couldn't transfer admin. Try again from the family menu.",
  householdContributeAction: "House wallet",
  householdContributeDesc: "Add money for this month's bills",
  householdContributePrompt:
    "*{name}* house wallet — {month}\n\nIn the pot: *{wallet}*\nThis month's contributions: *{total}*\n{lines}\n\nYour iwulo wallet: *{personal}*\n\nHow much are *you* contributing for this month's bills? (e.g. *5000*)\nThis moves money from your wallet into the family pot.",
  householdContributeNoneYet: "_No contributions into the pot yet this month._",
  householdContributeLine: "• {name}: {amount}",
  householdContributeInvalid: "Enter an amount of at least ₦100 (e.g. *5000* or *₦5k*).",
  householdContributeSaved:
    "Added *{amount}* to *{name}* house wallet ✅\n\nPot now: *{wallet}*\nContributions this month: *{total}*",
  householdContributePartner:
    "🏠 *{payer}* put *{amount}* in the *{name}* house wallet for this month's bills.",
  householdContributeNeedFunds:
    "Your iwulo wallet has *{personal}*. You need *{amount}* to add to the house pot.\n\nFund your wallet first, then open *House wallet*.",
  householdWalletHome:
    "*{name}* house wallet\n\nIn the pot: *{wallet}*\nYour wallet: *{personal}*\n\nAdd money, then pay light from the pot.\n\n_Type *more* for ledger and reminders._",
  householdWalletStart:
    "*House wallet*\n\nOne pot for the family's bills.\n\nCreate a family or join with a 6-character code.",
  householdWalletAddAction: "Add money",
  householdWalletPayAction: "Pay light",
  householdWalletMoreAction: "More",
  householdWalletBalanceLine: "🏠 House wallet: *{wallet}*",
  householdWalletPaidPartner:
    "🏠 *{payer}* paid *{amount}* for {category} from the *{name}* house wallet.",
  householdBillsAction: "Bill reminders",
  householdBillsDesc: "Remind the right person before due day",
  householdBillsHeader: "*{name}* — bill reminders\n\n{lines}",
  householdBillsNone: "_No bill reminders yet._",
  householdBillsLine: "• {label} — day {day} · {assignee}",
  householdBillsPrompt: "Add a reminder or go back:",
  householdBillAddAction: "Add bill",
  householdBillEnterLabel: "What bill should we remind about?\n\nE.g. *Light*, *DSTV*, *Data*.",
  householdBillEnterDueDay: "Which day of the month should we remind? (1–28)",
  householdBillInvalidDueDay: "Enter a day from *1* to *28*.",
  householdBillAssignPrompt: "Who should get the reminder?",
  householdBillAssignMe: "Remind me",
  householdBillAssignMeDesc: "I'll get the nudge",
  householdBillAssignThem: "Remind this person",
  householdBillCreated:
    "Reminder set ✅\n\n*{label}* — day {day}\nResponsible: *{assignee}*",
  householdBillCreateFailed: "Couldn't save that bill reminder. Try again.",
  householdBillAssignedToYou:
    "🏠 You're responsible for *{label}* in *{family}* — we'll remind you around day {day}.",
  householdBillDueReminder:
    "⏰ *{label}* is due for *{family}*.\n\nYou're the one assigned — fund it before it becomes a fight.",
  householdBillDuePrompt: "Pay now or open the family menu:",
  householdNotMember: "You're not in a family budget group.",
  householdAlreadyMember: "You're already in a family budget group.",
  householdInvalidCode: "That invite code isn't valid. Check and try again.",
  householdBudgetNotSet:
    "*{name}* — {month}\n\n{walletLine}\n\nNo family budget set yet ({members} members).\n\nAdmin can tap *Set family budget*.",
  householdBudgetSummary:
    "*{name} — {month}* ({members} members)\n\n{lines}\n\n*By person*\n{memberLines}\n\n*Family spent:* {totalSpent}\n*Planned:* {totalTarget}\n*Remaining:* {remaining}",
  householdMemberSpendLine: "👤 {name}: {total}",
  householdNoMemberSpend: "No family spending recorded yet this month.",
  householdBudgetConfirmHeading: "*Confirm family budget*",
  householdBudgetSaved: "Family budget saved ✅\n\nTotal planned: *{total}*",
  householdOrderHintOk:
    "👨‍👩‍👧 Family {category}: {spent} / {target}. After this: *{remaining}* left.",
  householdOrderHintOver:
    "👨‍👩‍👧 Family {category}: {spent} / {target}. This puts the family *{over}* over budget.",
  nudgeElectricityDue:
    "Based on your usual pattern, you often buy light every ~{usual} days — it's been {days} days. Need a top-up?",
  nudgeAirtimeDue:
    "You usually recharge airtime every ~{usual} days — it's been {days} days. Top up in one tap?",
  nudgeWalletLow:
    "Your wallet is running low. Fund once for instant one-tap checkout on light, airtime, and data.",
  nudgeSpendTipUp:
    "Your iwulo spending is up {pct}% this month vs last. Tap *My Spending* for a full breakdown.",
  nudgeEnvelopeOverspend:
    "Heads-up: your *{envelope}* envelope is at *{pct}%* ({spent} of {target}). Slow down or tweak the plan.",
  nudgeGoalCheckin:
    "Mid-month check-in on *{goal}*: you're at {progress} toward {target}. Still time to catch up — or adjust the plan.",
  nudgeLedgerQuiet:
    "Your budget is set, but the family ledger is quiet. Forward debit alerts here or type `log ₦X for food` so Autopilot can see real spend.",
  budgetGoalProgress: "🎯 Goal: *{goal}* — {progress} / {target} ({pct}%)",
  moneyPictureHeader: "*Money picture — {month}*",
  moneyPictureBills: "⚡ Paid on iwulo: *{total}* ({count} bills) — tracked automatically",
  moneyPictureLedger: "📒 {name} ledger: *{total}* ({count} entries)",
  moneyPictureLedgerHint:
    "📒 Life spend: join a household and forward debit alerts (or `log ₦X`) — other apps aren't auto-seen.",
  moneyPictureCombined: "📊 Combined view: *{total}*",
  moneyPictureNoBudget: "No budget yet — tap *Set budget* and I'll build a plan with you.",
  aiLogExpenseHint:
    "To log spending, type `log ₦2000 for food` or forward a bank debit alert. Join a household first if you haven't.",
  marketingOptOutConfirm:
    "Got it — we won't send promotional reminders anymore. You'll still get order updates and receipts.",
  verifyAccount: "Verify Account",
  kycFlowTitle: "Account details",
  kycTrustFooter: "iwulo is NDPC-compliant — your personal data is protected.",
  kycIntro: "*Verify account*\n\nLink BVN + bank to fund wallet and sell airtime.",
  kycEnterBvn: "Enter your *11-digit BVN* (Bank Verification Number):",
  kycInvalidBvn: "Invalid BVN. Enter exactly *11 digits*, or type *cancel*.",
  kycVerifyingBvn: "Checking your BVN with Paystack...",
  kycBvnFailed:
    "We couldn't verify that BVN. Check the number and try again, or contact support if the issue persists.",
  kycPhoneMismatch:
    "The phone on your BVN record doesn't match this WhatsApp number. Enter your *date of birth* to confirm it's you (DD-MM-YYYY, e.g. 15-03-1990):",
  kycEnterDob: "Enter your date of birth (DD-MM-YYYY):",
  kycDobMismatch: "Date of birth doesn't match our records. Try again or type *cancel*.",
  kycConfirmIdentity: "Is this you?\n\n*{name}*\n\nConfirm to continue linking your bank account.",
  kycYesThatsMe: "Yes, that's me",
  kycNotMe: "Not me",
  kycConfirmPrompt: "Tap *Yes, that's me* or *Not me* to continue.",
  kycPhoneVerified: "Identity confirmed ✅ Now link your bank account.",
  kycLinkBankPrompt: "Select the bank where your account is linked to your BVN:",
  selectBank: "Select your bank:",
  chooseBank: "Choose Bank",
  otherBanks: "Other Banks",
  selectBankHint: "Please pick your bank from the list.",
  invalidBank: "Invalid bank. Please select from the list.",
  kycEnterAccount: "Enter your *10-digit account number* for *{bank}*:",
  kycInvalidAccount: "Invalid account number. Enter *10 digits*, or type *cancel*.",
  kycVerifyingBank: "Verifying your bank account...",
  kycBankMismatch:
    "That account doesn't match your BVN. Check the account number and bank, then try again.",
  kycBankFailed: "Bank verification failed. Please try again later.",
  kycComplete:
    "*Account verified* ✅\n\nStatus: *{status}*\nName: {name}\nBank: {bank}\nWallet limit: *{limit}*\n\nYou can now fund your wallet and pay in one tap.",
  kycAlreadyVerified:
    "You're already verified ✅\n\nName: {name}\nBank: {bank}\nWallet limit: *{limit}*",
  kycCancelled: "Verification cancelled.",
  kycRequiredForWallet:
    "Verify your account before funding your wallet. You can still *Pay via Transfer* or *Pay with card* at checkout — no verification needed.\n\nTap *Verify Account* to start — takes about 2 minutes.",
  kycWalletLimitReached:
    "This deposit would exceed your wallet limit of *{limit}*. Complete bank verification for a higher limit, or spend from your current balance first.",
  kycStatusNone:
    "Verification: *Unverified*\n\nVerify to fund your wallet. Pay-per-order still works via *Pay Now*.",
  kycStatusSummary:
    "Verification: *{status}*\nName: {name}\nBank: {bank}\nWallet limit: *{limit}*",
  kycEnterBvnForBank: "Re-enter your *11-digit BVN* to link your bank account:",
  buySupermarket: "Shop Groceries",
  menuDescSupermarket: "Browse aisles, search, cart & pickup",
  supermarketUnavailable: "Grocery shopping is not available right now.",
  supermarketHubTitle: "Shop groceries",
  supermarketHubListButton: "Choose",
  supermarketWelcome:
    "Browse aisles, search items, and checkout for store pickup.",
  supermarketBrowseTitle: "Browse aisles",
  supermarketBrowseListButton: "Pick aisle",
  supermarketBrowsePrompt: "Tap an aisle to see products.",
  supermarketSearchTitle: "Search items",
  supermarketSearchPrompt: "🔍 Type what you're looking for (e.g. rice, coke):",
  supermarketSearchResults: "Search results",
  supermarketPickProduct: "Pick a product",
  supermarketPickQty: "How many?",
  supermarketProductDetail: "{icon} *{name}*\n{price}/{unit} · {category} · {floor}\n{stock}",
  supermarketResultsHeader: "{category}",
  supermarketAddHint: "Tap a product to add it to your cart.",
  supermarketQtyOther: "Other amount",
  supermarketEnterQty: "How many *{name}*? Reply with a number (max {max}).",
  supermarketAdded:
    "✅ Added *{name}* × {qty} ({lineTotal})\n\nCart: *{cartTotal}* ({itemCount} items)",
  supermarketEmptyCart: "Your cart is empty.",
  supermarketCartHeader: "Your cart",
  supermarketCartTotal: "Total: *{total}* · {itemCount} items",
  supermarketCartActions: "Tap an option below.",
  supermarketCartRow: "My cart",
  supermarketCartCleared: "Cart cleared.",
  supermarketViewCart: "View cart",
  supermarketKeepShopping: "Keep shopping",
  supermarketPayNow: "Pay now",
  supermarketAddMore: "Add more",
  supermarketClearCart: "Clear cart",
  supermarketNextPage: "Next page →",
  supermarketPrevPage: "← Previous",
  supermarketChooseAction: "Choose",
  supermarketHelp:
    "*Grocery help*\n\n• Tap *Browse aisles* to shop by category\n• Tap *Search* and type an item name\n• Tap *My cart* anytime to review or pay\n\nPickup QR is sent after payment.",
  supermarketInvalidOption: "Tap an option from the list, or type *menu* to go back.",
  supermarketInvalidAdd: "Couldn't add that item. Try again from the product list.",
  supermarketNoProducts: "No products in stock right now.",
  supermarketNoResults: 'No items found for "{query}".',
  supermarketOutOfStock: "Not enough stock for that quantity.",
  supermarketOutOfStockItem: "*{name}* is out of stock. Update your cart and try again.",
  supermarketOrderSummary:
    "*Grocery Order*\n\n{items}\n\nTotal: *{amount}*\n\nWallet balance: {balance}",
  supermarketDemoPay:
    "💳 Demo payment — open this link to simulate success:\n\n{url}",
  sellAirtime: "Sell Airtime",
  selectSellTelco: "Select the network you want to sell from:",
  selectSellTelcoHint: "Pick your network from the list.",
  enterSellAirtimeAmount: "Airtime amount to sell (face value).\nWe pay *{rate}* after verify.",
  airtimeSellDisabled: "Sell airtime unavailable right now.",
  airtimeSellKycRequired: "Verify account first (BVN + bank).",
  airtimeSellMinAmount: "Minimum is ₦100.",
  airtimeSellMaxAmount: "Maximum is ₦5,000 per sell.",
  airtimeSellDailyLimit: "Daily sell limit reached. Try tomorrow.",
  airtimeSellPendingOrder: "You have a pending sell. Wait for it to finish.",
  airtimeSellQuote: "{telco} · {face} → *{payout}* ({rate})\n\nWhere should we send it?",
  payoutWallet: "Wallet",
  payoutBank: "Bank",
  payoutBankCash: "Cash to bank",
  payoutBankCashDesc: "Send Naira to your linked bank account",
  payoutSpendBalance: "Iwulo Spend",
  payoutSpendBalanceDesc: "Instant prepaid balance — pay bills & airtime in one tap",
  payoutChooseDestination: "Choose payout",
  airtimeSellChoosePayout: "Tap an option from the list.",
  airtimeSellInstructions:
    "Send *{face}* {telco} to *{collection}*\n\n{hint}\n\nYou get *{payout}* · Ref {ref}",
  airtimeSellConfirmSent: "Sent the airtime?",
  airtimeSent: "I've sent it",
  airtimeSellTapSent: 'Tap *"I\'ve sent it"* when done.',
  airtimeSellSubmitted: "Verifying *{face}* · Payout {payout}\nRef {ref}",
  airtimeSellPaidWallet: "Credited *{payout}* to iwulo Spend · Ref {ref}",
  airtimeSellBankPending: "Sending *{payout}* to {bank} · Ref {ref}",
  airtimeSellRejected: "Sell cancelled · {face} · Ref {ref}",
  airtimeSellPaidBank: "Paid *{payout}* to bank · Ref {ref}",
  airtimeSellBankFailedWallet: "Bank failed — *{payout}* added to wallet · Ref {ref}",
  collectPayment: "Collect payment",
  menuDescCollect: "Contactless POS QR",
  collectEnterAmount: "*Collect payment*\n\nHow much should the customer pay? Pick an amount or type e.g. *5000*.",
  collectCustomAmountHint: "Type the amount in Naira (e.g. *3500*). Minimum ₦100.",
  collectInvalidAmount: "Invalid amount. Enter at least *₦100*, or pick from the list.",
  collectMinAmount: "Minimum collection is *{min}*.",
  collectQrCaption: "*{amount}* · Ref {ref}\n\nCustomer scans to pay contactlessly — card, USSD, or bank. Expires in 30 min.",
  collectCheckoutFallback: "Or pay here:\n{url}",
  collectImageFallback: "Tap the payment link below if the QR image did not appear.",
  collectShareHint: "Show this QR to your customer. You'll get a receipt when they pay.",
  collectNewAmount: "New amount",
  collectCancelInvoice: "Cancel invoice",
  collectKycRequired: "Verify your account first to receive payments into your wallet.",
  collectPosTitle: "*Your POS is ready* 📱",
  collectPosCaption:
    "Print this card at your shop. Customers scan the QR to pay contactlessly — card, USSD, or bank on their phone.",
  collectPosAccount: "*{bank}*\nAccount: *{account}*\nName: {name}",
  collectPosPayLink: "Pay link:\n{url}",
  collectPosContactlessOnly:
    "Bank transfer isn't on your account yet — customers pay contactlessly via the QR/link above. Payments still credit your wallet.",
  collectPosDvaUnavailable:
    "Your Paystack account doesn't have a dedicated bank number yet. Contactless POS works — share the QR or link below.",
  collectPrintHint: "Contactless payments credit your iwulo wallet automatically.",
  collectResendCard: "Send again",
  collectionPaid: "*Payment received* ✅\n\n*{amount}* added to wallet · Ref {ref}\nBalance: *{balance}*",
  collectionExpired: "Invoice *{ref}* expired. Generate a new one anytime.",
  sellCrypto: "Sell crypto",
  menuDescCrypto: "USDT → bank or iwulo spend",
  cryptoSelectNetwork: "Which network is your USDT on?",
  cryptoNetworkBep20: "BEP20 (BSC)",
  cryptoNetworkTrc20: "TRC20 (Tron)",
  cryptoEnterAmount: "How much *USDT* do you want to sell?\n\nNetwork: *{network}*\nType the amount (min {min} USDT).",
  cryptoInvalidNetwork: "Pick a network from the list.",
  cryptoInvalidAmount: "Enter a valid amount (minimum *{min} USDT*).",
  cryptoConfirmQuote:
    "You send *{amount} USDT* ({network})\nYou receive ~*{ngn}*\n\nPayout: *{payout}*\n{payoutDetail}\n\nConfirm to get your deposit address.",
  cryptoPayoutIntro: "Selling *{amount} USDT* ({network}) for ~*{ngn}*\n\nWhere should we send your Naira?",
  cryptoPayoutBankDetail: "To *{bank}* account ending *{last4}*",
  cryptoPayoutSpendDetail: "To your *iwulo Spend* balance — use for electricity, airtime & data instantly",
  cryptoSpendNotConfigured: "Iwulo Spend payout for crypto is not live yet. Choose *Cash to bank* or contact support.",
  cryptoDepositInstructions:
    "*Send USDT now*\n\nAmount: *{amount} USDT*\nNetwork: *{network}* (only this network)\n\nAddress:\n`{address}`\n\nYou receive ~*{ngn}*\n{payoutDetail}\nRef: {ref}\n\nExpires in 30 minutes.",
  cryptoDepositTag: "Memo / Tag: `{tag}`",
  cryptoDepositHint: "We'll notify you when your crypto is received and your payout is complete.",
  cryptoTapConfirm: "Tap *Yes, continue* to get your deposit address.",
  cryptoKycRequired: "Verify your account (BVN + bank) first to sell crypto and receive Naira in your bank.",
  cryptoOfframpDisabled: "Sell crypto is not available right now. Try again later.",
  cryptoOfframpProcessing: "Crypto deposit received — processing your *{amount} USDT* sell.\nRef {ref}",
  cryptoOfframpPaidBank: "*Naira sent* ✅\n\n*{amount}* sent to your *{bank}* account ending *{last4}*\nRef {ref}",
  cryptoOfframpPaidSpend:
    "*Credited to iwulo Spend* ✅\n\n*{amount}* added · Balance: *{balance}*\nRef {ref}\n\nPay electricity, airtime & data in one tap.",
  cryptoOfframpFailed: "Crypto sell failed · Ref {ref}\n{reason}",
  voiceProcessing: "Listening to your voice note…",
  voiceHeard: "I heard: _{text}_",
  voiceTranscriptionFailed: "I couldn't understand that. Try again or tap _menu_.",
  voiceDisabled: "Voice notes aren't available right now. Type _menu_ or tap an option.",
  voiceTooLong: "Voice note too long. Keep it under {max} seconds.",
  voiceConfirmPrompt: "Is that correct? Tap *Yes* to continue or *Cancel* to try again.",
  voiceConfirmDigit: "{label}: *{text}* — correct?",
  voiceLowConfidence: "I'm not fully sure I heard you right — please confirm below.",
  voiceTryAgain: "No problem — send another voice note or type your reply.",
  meterLabel: "Meter",
  onboardingVoiceTip: "You can *speak* instead of typing — send a voice note anytime.",
  buyGiftCard: "Gift cards",
  menuDescGiftCard: "iTunes, Steam, Netflix & more",
  loadingGiftCardBrands: "Loading gift card brands…",
  selectGiftCardBrand: "Which gift card do you want?",
  chooseGiftCard: "Choose brand",
  selectGiftCardBrandHint: "Pick a gift card brand from the list.",
  invalidGiftCardBrand: "That brand isn't available. Pick from the list.",
  loadingGiftCardPlans: "Loading denominations…",
  giftCardsUnavailable:
    "Gift cards aren't live yet. VTpass doesn't offer iTunes, Steam, or similar cards — we're wiring Reloadly next. Type *menu* for other services.",
  giftCardPlansUnavailable: "No denominations available for that brand right now. Try another brand or *menu*.",
  selectGiftCardPlan: "Pick a denomination:",
  chooseGiftCardPlan: "Choose amount",
  selectGiftCardPlanHint: "Select a denomination from the list.",
  invalidGiftCardPlan: "Invalid selection. Pick a denomination from the list.",
  giftCardOrderSummary:
    "*Gift card order*\n\nBrand: {brand}\nPlan: {plan}\nAmount: {amount}\n\nWallet balance: {balance}",
  giftCardDelivered:
    "*Gift card ready* 🎁\n\nBrand: *{brand}*\nPlan: {plan}\nAmount: {amount}\n\n*Code / PIN:*\n{code}\n\nRef: {ref}\n\nKeep this code safe — do not share publicly.",
  shipParcel: "Ship parcel",
  menuDescShip: "Send a package — pickup to delivery",
  shipDisabled:
    "Parcel shipping is in preview. Set LOGISTICS_ENABLED=true to try the mock flow. Type *menu* for other services.",
  shipSelectSize: "What size is your parcel?",
  shipChooseSize: "Choose size",
  shipInvalidSize: "Pick a size from the list.",
  shipEnterPickup:
    "Where should we pick up?\n\nTap 📎 → *Location* → *Send location*.\n\nOr type the full address (or send a voice note).",
  shipEnterDropoff:
    "Where are we delivering to?\n\nTap 📎 → *Location* → *Send location*.\n\nOr type the full address.",
  shipInvalidAddress:
    "Share your location (📎 → Location → Send location) or send a fuller address (street, area, city).",
  shipLocationPinned:
    "📍 *Location pinned*\n\n{location}\n\nGoogle Maps:\n{mapsLink}",
  shipLocationApprox:
    "📍 *Location saved* (couldn't pin exactly)\n\n{location}\n\nSearch on Google Maps:\n{mapsLink}",
  shipQuoteFailed: "We couldn't get a quote. Try again from *menu*.",
  shipQuoteSummary:
    "*Shipping quote* (mock)\n\nFrom: {pickup}\nTo: {dropoff}\nSize: {size}\nFee: *{amount}*\nPartner: {partner}\nETA: {eta}\n\nWallet: {balance}",
  shipProcessing: "Payment received. Booking pickup with partner…",
  shipBookingConfirmed:
    "*Parcel booked*\n\nTracking: *{trackingRef}*\nCourier: {partner}\nETA: {eta}\n\nFrom: {pickup}\nTo: {dropoff}\nPaid: {amount}\n\nStatus updates will arrive here.",
  shipRiderAssigned:
    "🚚 *Nearest rider assigned*\n\nRider: *{rider}*\nDistance to pickup: {distance}\n\nWe're starting pickup now.",
  shipNoRiderNearby:
    "No rider is close enough right now. We'll continue with backup partner dispatch.",
  shipStatusPickedUp: "📦 *Picked up* — {trackingRef}\nYour parcel is with the rider.",
  shipStatusInTransit: "🚚 *In transit* — {trackingRef}\nOn the way to destination.",
  shipStatusDelivered: "✅ *Delivered* — {trackingRef}\nParcel handed over. Thank you for using iwulo.",
  riderApplyReceived:
    "*Rider application received* ✅\n\nStatus: *{status}*\n\nOps will review and contact you for approval.",
  riderStatusNone:
    "You don't have a rider profile yet.\n\nType *rider apply* to start onboarding.",
  riderStatusSummary:
    "*Rider status*\n\nStatus: *{status}*\nAvailability: *{online}*\nLast location update: {lastLocation}",
  riderOnline: "Online",
  riderOffline: "Offline",
  riderNever: "Never",
  riderOfflineSet: "You're now *offline* for dispatch.",
  riderNotApproved:
    "Your rider account is not approved for dispatch yet. Type *rider status* to check progress.",
  riderShareLocation:
    "Share your live pickup position now.\n\nTap 📎 → *Location* → *Send your current location*.",
  riderNeedLocationPin:
    "Please send a location pin to go online for nearby orders.",
  riderOnlineSet:
    "You're now *online* ✅\n\nProximity dispatch is active. We'll assign orders near your pin.",
  riderDispatchOffer:
    "📦 *New nearby shipment assigned*\n\nPickup: {pickup}\nDropoff: {dropoff}\nFee: {amount}\nDistance to pickup: {distance}\n\nMove to pickup and update ops if blocked.",
  bookFlight: "Book flight",
  menuDescFlight: "Domestic flights — Lagos, Abuja & more",
  flightDisabled:
    "Flight booking is in preview. Set FLIGHTS_ENABLED=true to try the mock flow. Type *menu* for other services.",
  flightSelectRoute: "Which route do you want to fly?",
  flightChooseRoute: "Choose route",
  flightInvalidRoute: "Pick a route from the list.",
  flightEnterDate: "When do you want to fly?\n\n*{route}*",
  flightDateTomorrow: "Tomorrow",
  flightDateNextWeek: "In 1 week",
  flightDateHint: "Or type a date as YYYY-MM-DD (e.g. 2026-07-15).",
  flightInvalidDate: "Use *Tomorrow*, *In 1 week*, or a future date like 2026-07-15.",
  flightSearching: "Searching flights…",
  flightSearchFailed: "Could not search flights. Try again from *menu*.",
  flightNoOffers: "No flights found for that date. Try another date or route.",
  flightSelectOffer: "Pick a flight:",
  flightChooseOffer: "Choose flight",
  flightInvalidOffer: "Pick a flight from the list.",
  flightEnterPassenger: "Passenger name (as on ID):\n\n*{airline} {flight}* · {amount}\n\nSend *First Last* (e.g. Ada Okonkwo).",
  flightInvalidPassenger: "Send full name as *First Last* (must match travel ID).",
  flightQuoteSummary:
    "*Flight quote* (mock)\n\nRoute: {route}\nDate: {date}\nTime: {time}\n{airline} {flight}\nPassenger: {passenger}\nFee: *{amount}*\nPartner: {provider}\n\nWallet: {balance}",
  flightProcessing: "Payment received. Issuing ticket…",
  flightTicketConfirmed:
    "*Ticket confirmed*\n\nPNR: *{pnr}*\nTicket: {ticketRef}\nPassenger: {passenger}\n{airline} {flight}\n{route} · {date}\n{time}\nPaid: {amount}\n\nSafe travels with iwulo.",
  flightBookingFailed: "Ticket issue failed. Contact support with your payment reference.",
  householdExpenseFoundTitle: "*Possible household expense*",
  householdExpenseCardBody:
    "Amount: *{amount}*\nCategory: *{category}*\nPaid by: *{payer}*\nVisibility: *{visibility}*",
  householdExpenseCardHint: "Add to your shared ledger?",
  householdExpenseAddAction: "Add expense",
  householdExpenseEditAction: "Edit",
  householdExpenseIgnoreAction: "Ignore",
  householdExpenseToggleShared: "Shared",
  householdExpenseToggleShareThis: "Share",
  householdExpenseTogglePrivate: "Private",
  householdExpenseTogglePrivateThis: "Make private",
  householdExpenseAdded:
    "Added *{amount}* for *{category}* to your household ledger.",
  householdExpenseIgnored: "Okay, I won't add this to your ledger.",
  householdExpensePromptEditAmount:
    "Send the correct amount (e.g. *₦12,500* or *12500*).",
  householdExpensePromptEditCategory:
    "Send the category (e.g. *Groceries*, *Transport*, *Rent*).",
  householdExpenseUpdated: "Updated. Review below and confirm.",
  householdExpenseNeedHousehold:
    "You're not in a household yet. Create or join one from the main menu to log shared expenses.",
  householdExpenseNotFound: "That expense card has expired. Forward the message again to retry.",
  householdExpenseVisibilityShared: "Shared with household",
  householdExpenseVisibilityPrivate: "Private (only you)",
  householdLedgerHeader: "*{household}* — last {count} expenses",
  householdLedgerRow: "• {date} · {category} · {amount} · {payer}{privacy}",
  householdLedgerEmpty:
    "No shared expenses yet. Forward a WhatsApp message here or type `log ₦X for Y` to start.",
  householdLedgerFooter: "Tip: forward any WhatsApp message with an amount to log it.",
  householdPartnerNotified:
    "🏠 *{payer}* logged *{amount}* for *{category}* on your household ledger.",
  householdPartnerPaid:
    "🏠 *{payer}* paid *{amount}* for *{category}* — logged on your household ledger.",
  householdLedgerAction: "View shared ledger",
  householdLedgerActionDesc: "See recent household expenses",
};

const yo: Catalog = {
  ...en,
  welcomePersonal:
    "Pẹlẹ o *{name}*! 👋\n\nKaabo si *iwulo* ⚡\n\nSanwo iná, ra airtime, tàbí ra data — gbogbo rẹ̀ lórí WhatsApp.\n\nIye owó wallet: *{balance}*",
  welcomeGeneric:
    "Pẹlẹ o! 👋\n\nKaabo si *iwulo* ⚡\n\nSanwo iná, ra airtime, tàbí ra data — gbogbo rẹ̀ lórí WhatsApp.\n\nIye owó wallet: *{balance}*",
  whatWouldYouLike: "Kí ni o fẹ́ ṣe lónìí? Yan ọ̀nà kan lókè.",
  tip: '_Àlàyé: kọ bíi pé "Ra iná ₦5000 prepaid IKEDC mita 04212345678" — tàbí kọ *menu*, *cancel*, tàbí *iranlọwọ*._',
  navigationHint:
    "_Àṣìṣe? Kọ *menu*, *fagilé*, tàbí *iranlọwọ*. O lè yí padà sí airtime tàbí data nígbàkúgbà._",
  navigationPrompt: "Ṣe o fẹ́ padà tàbí yí padà?",
  walletBalance: "Iye owó wallet: *{balance}*",
  servicesOptions: "Àwọn Iṣẹ́",
  servicesMenu: "Iná, airtime àti data:",
  moreOptions: "Àwọn yòókù:",
  buyElectricity: "Ra Iná",
  checkBalance: "Wo Iye Owó",
  fundWallet: "Fi Owó Sí",
  history: "Ìtàn",
  help: "Ìrànlọ́wọ́",
  changeLanguage: "Èdè",
  cancel: "Fagilé",
  prepaid: "Tẹ́lẹ̀",
  postpaid: "Tó ṣe Sanwó",
  selectDisco: "Yan ilé-iṣẹ́ iná rẹ (DISCO):",
  chooseDisco: "Yan DISCO",
  selectDiscoHint: 'Yan DISCO láti inú àkójọ, tàbí kọ bíi "IKEDC" tàbí "Ibadan".',
  invalidDisco: "DISCO kò tọ̀nà. Jọ̀wọ́ gbìyànjú lẹ́ẹ̀kansí.",
  meterTypePrompt: "Irú mita wo ni o ní?",
  enterMeter: "Jọ̀wọ́ tẹ nọ́mbà mita *{meterType}* rẹ fún {disco}:",
  enterMeterAgain: "Jọ̀wọ́ tẹ nọ́mbà mita rẹ lẹ́ẹ̀kansí, tàbí tẹ Fagilé.",
  invalidMeter: "Nọ́mbà mita kò tọ̀nà. Jọ̀wọ́ tẹ nọ́mbà tó tọ̀nà.",
  verifyingMeter: "N ṣàyẹ̀wò nọ́mbà mita...",
  meterVerified:
    "*Mita Ti Jẹ́ Ṣàyẹ̀wò*\n\nOrúkọ: {name}\nDISCO: {disco}\nMita: {meter}\nIrú: {type}{address}",
  yesContinue: "Bẹ́ẹ̀ni, Tẹ̀síwájú",
  reenterMeter: "Tẹ Mita Lẹ́ẹ̀kansí",
  confirmMeter: "Jọ̀wọ́ jẹ́rìísí tàbí tẹ nọ́mbà mita lẹ́ẹ̀kansí.",
  enterAmount: "Elo iná ni o fẹ́ {action}?",
  orChoose: "Tàbí yan:",
  customAmount: "Iye Tìrẹ",
  minimumAmount: "Iye tó kéré jùlọ ni ₦100. Jọ̀wọ́ tẹ iye tó tọ̀nà.",
  orderSummary:
    "*Àkópapọ̀ Àṣẹ*\n\nDISCO: {disco}\nMita: {meter}\nOníbàárà: {customer}\nIrú: {type}\nIye: *{amount}*\n\nIye wallet: {balance}",
  payFromWallet: "San Láti Wallet",
  payTransfer: "Gbigbe Owó",
  payViaTransfer: "San Nípa Gbigbe",
  fundWalletFirst: "Fi Owó Sí Wallet",
  canPayFromWallet: "\n\nO lè san láti wallet rẹ lẹ́sẹ̀kẹsẹ̀.",
  insufficientWallet: "\n\nOwó wallet kò tó. San nípa gbigbe owó.",
  choosePayment: "Jọ̀wọ́ yan ọ̀nà ìsanwó.",
  processing: "N ṣe àṣẹ iná rẹ...",
  waitingTransfer:
    "N dúró fún gbigbe owó rẹ. A ó kìyèsi rẹ fúnrararẹ̀.\n\nTẹ *Ra Iná* nígbà tó bá yá, tàbí *Fagilé* láti bẹ̀rẹ̀ lẹ́ẹ̀tun.",
  orderProcessing: "A ń ṣe àṣẹ rẹ. Jọ̀wọ́ dúró...",
  cancelled: "Ti fagilé. Padà sí àkójọ àkọ́kọ́.",
  errorGeneric: "Nǹkan kan ṣẹlẹ̀. Jọ̀wọ́ gbìyànjú lẹ́ẹ̀kansí tàbí kọ *ìrànlọ́wọ́*.",
  helpText:
    "*Ìrànlọ́wọ́ iwulo*\n\n1. Tẹ *Ra Iná*\n2. Yan DISCO rẹ\n3. Yan prepaid tàbí postpaid\n4. Tẹ nọ́mbà mita\n5. Jẹ́rìísí àti san\n\nPrepaid: o gba àmì lẹ́sẹ̀kẹsẹ̀.\nPostpaid: a fi ìmúdájú ránṣẹ́ sí ọ.",
  balanceMessage:
    "Iye owó wallet rẹ: *{balance}*\n\nFi owó sí wallet láti ra iná pẹ̀lú ìgbà kan.",
  noTransactions: "Kò sí ìṣowo iná sibẹ̀sibẹ̀.",
  recentTransactions: "*Àwọn Ìṣowo Tó Ṣẹṣẹ*\n\n{lines}",
  settingUpWallet: "N ṣètò àkántì wallet rẹ...",
  walletSetupFailed: "Kò le ṣètò àkántì wallet. Jọ̀wọ́ gbìyànjú lẹ́ẹ̀kansí.",
  fundWalletTitle: "*Fi Owó Sí Wallet*",
  fundWalletBody:
    "Gbe owó sí:\n\nBank: *{bank}*\nÀkántì: *{account}*\n\nA ó fi owó kun fúnrararẹ̀. Iye tó kéré jùlọ ni ₦100.\n\nLẹ́yìn rẹ̀, tẹ *Ra Iná* láti tẹ̀síwájú.",
  payTransferTitle: "*San {amount} Nípa Gbigbe Owó*",
  payTransferBody:
    "Bank: *{bank}*\nÀkántì: *{account}*\n\nGbe *iye náà gangan* láti app banki rẹ. Àmì iná yóò wá fúnrararẹ̀.\n\nRef: {ref}\n\nÀkántì yìí yóò parí ní ìṣẹ́jú 30.",
  insufficientBalance: "Owó wallet kò tó.",
  paymentFailed: "Ìsanwó kùnà. Owó wallet kò tó.",
  allSetOrder:
    "Ó ti parí! Àṣẹ rẹ:\n\nDISCO: {disco}\nMita: {meter}\nOníbàárà: {customer}\nIye: *{amount}*",
  selectLanguage: "Yan èdè rẹ / Choose your language:",
  languageChanged: "A ti yí èdè padà sí *{language}* ✅",
  tokenDelivered:
    "*Àmì Iná Ti Wá* ⚡\n\nDISCO: {disco}\nMita: {meter}\nIye: {amount}{units}\n*Àmì:*\n{token}\n\nRef: {ref}\n\nPe *100# lórí mita rẹ láti fi sínú.",
  billSuccess:
    "*Ìsanwó Bílì Ṣe Àṣeyọrí* ✅\n\nDISCO: {disco}\nMita: {meter}\nOníbàárà: {customer}\nIye: {amount}\n\nRef: {ref}\n\nO ṣeun fún lílo iwulo!",
  transactionError: "Àṣìṣe ìṣowo: àlàyé kò pọ̀. Kàn sí àtìlẹyìn.",
  failedVendRefund: "Àmì kò lè wá. A ti da *{amount}* padà sí wallet rẹ.\n\nRef: {ref}",
  failedVendPending:
    "A gba owó rẹ ṣùgbọ́n a kò lè fi {type} ránṣẹ́ síbẹ̀sibẹ̀.\n\nRef: {ref}\n\nẸgbẹ́ wa ti gba ìkìlọ̀.",
  paymentReceived: "A ti gba owó! N ṣe àṣẹ iná rẹ...",
  walletFunded:
    "*Wallet Ti Gba Owó* ✅\n\nIye: {amount}\nIye tuntun: *{balance}*\n\nO lè ra iná lẹ́sẹ̀kẹsẹ̀ láti wallet rẹ.",
  meterVerificationFailed: "Ìṣàyẹ̀wò mita kùnà.",
  selectPrepaidPostpaid: "Jọ̀wọ́ yan prepaid tàbí postpaid.",
  gotItBuyElectricity: "Ó dára — o fẹ́ ra iná. DISCO wo ni o wà?",
  electricityFlowHeader: "Ra iná",
  electricityFlowBody: "Kọ DISCO, irú mítà, nọ́mbà mítà, àti owó rẹ nínú fọ́ọ̀mù kan.",
  electricityFlowFooter: "A ó fi tọ́kìn ránṣẹ́ síbí lẹ́yìn ìsanwó",
  electricityFlowCta: "Ra tọ́kìn",
  electricityFlowInvalid: "Ìdáhùn fọ́ọ̀mù kò pé. Jọ̀wọ́ gbìyànjú lẹ́ẹ̀kansí.",
  prepaidOrPostpaid: "{disco} — mita prepaid tàbí postpaid?",
  chooseAmount: "Yan Iye",
  wrongMeter: "Mita Kò Tọ̀nà",
};

const ig: Catalog = {
  ...en,
  welcomePersonal:
    "Ndewo *{name}*! 👋\n\nNnọọ na *iwulo* ⚡\n\nKwụọ ụgwọ ọkụ, zụta airtime, ma ọ bụ data — niile na WhatsApp.\n\nEgo wallet: *{balance}*",
  welcomeGeneric:
    "Ndewo! 👋\n\nNnọọ na *iwulo* ⚡\n\nKwụọ ụgwọ ọkụ, zụta airtime, ma ọ bụ data — niile na WhatsApp.\n\nEgo wallet: *{balance}*",
  whatWouldYouLike: "Kedu ihe ị chọrọ ime taa? Họrọ nhọrọ n'okpuru.",
  tip: '_Ndụmọdụ: dee ka "Zụta ọkụ ₦5000 prepaid IKEDC mita 04212345678" — ma ọ bụ dee *menu*, *kagbuo*, ma ọ bụ *enyemaka*._',
  navigationHint:
    "_Njehie? Dee *menu*, *kagbuo*, ma ọ bụ *enyemaka*. Ị nwere ike ịgbanwe gaa airtime ma ọ bụ data ugbu a._",
  navigationPrompt: "Ị chọrọ lọghachi ma ọ bụ gbanwe?",
  walletBalance: "Ego wallet: *{balance}*",
  servicesOptions: "Ọrụ Ụgwọ",
  servicesMenu: "Ọkụ, airtime na data:",
  moreOptions: "Ọzọkwa:",
  buyElectricity: "Zụta Ọkụ",
  checkBalance: "Le Ego",
  fundWallet: "Tinye Ego",
  history: "Akụkọ",
  help: "Enyemaka",
  changeLanguage: "Asụsụ",
  cancel: "Kagbuo",
  prepaid: "Prepaid",
  postpaid: "Postpaid",
  selectDisco: "Họrọ DISCO gị (ụlọ ikike ọkụ):",
  chooseDisco: "Họrọ DISCO",
  selectDiscoHint: 'Họrọ DISCO na ndepụta, ma ọ bụ dee ka "IKEDC" ma ọ bụ "Ibadan".',
  invalidDisco: "DISCO adịghị mma. Biko nwaa ọzọ.",
  meterTypePrompt: "Kedu ụdị mita ị nwere?",
  enterMeter: "Biko tinye nọmba mita *{meterType}* gị maka {disco}:",
  enterMeterAgain: "Biko tinye nọmba mita gị ọzọ, ma ọ bụ pịa Kagbuo.",
  invalidMeter: "Nọmba mita adịghị mma. Biko tinye nọmba ziri ezi.",
  verifyingMeter: "Na-enyocha nọmba mita...",
  meterVerified:
    "*Enyochala Mita*\n\nAha: {name}\nDISCO: {disco}\nMita: {meter}\nỤdị: {type}{address}",
  yesContinue: "Ee, Gaa n'ihu",
  reenterMeter: "Tinye Mita Ọzọ",
  confirmMeter: "Biko kwado ma ọ bụ tinye nọmba mita ọzọ.",
  enterAmount: "Ego ole ka ị chọrọ {action}?",
  orChoose: "Ma ọ bụ họrọ:",
  customAmount: "Ego Gị",
  minimumAmount: "Ego kacha nta bụ ₦100. Biko tinye ego ziri ezi.",
  orderSummary:
    "*Nchịkọta Iwu*\n\nDISCO: {disco}\nMita: {meter}\nOnye ahịa: {customer}\nỤdị: {type}\nEgo: *{amount}*\n\nEgo wallet: {balance}",
  payFromWallet: "Kwụọ site na Wallet",
  payTransfer: "Nyefee Bank",
  payViaTransfer: "Kwụọ site na Nyefee",
  fundWalletFirst: "Tinye Ego na Wallet",
  canPayFromWallet: "\n\nỊ nwere ike ịkwụọ site na wallet gị ozugbo.",
  insufficientWallet: "\n\nEgo wallet ezughị. Kwụọ site na nyefee bank.",
  choosePayment: "Biko họrọ ụzọ ịkwụ ụgwọ.",
  processing: "Na-ahazi ịzụta ọkụ gị...",
  waitingTransfer:
    "Na-eche nyefee gị. Anyị ga-eme ka ị mara ozugbo.\n\nPịa *Zụta Ọkụ* mgbe ị dị njikere, ma ọ bụ *Kagbuo*.",
  orderProcessing: "A na-ahazi iwu gị. Biko chere...",
  cancelled: "Akagburu. Lọghachi na menu isi.",
  errorGeneric: "Ihe adịghị mma. Biko nwaa ọzọ ma ọ bụ dee *enyemaka*.",
  helpText:
    "*Enyemaka iwulo*\n\n1. Pịa *Zụta Ọkụ*\n2. Họrọ DISCO gị\n3. Họrọ prepaid ma ọ bụ postpaid\n4. Tinye nọmba mita\n5. Kwado ma kwụọ\n\nPrepaid: ị na-enweta token ozugbo.\nPostpaid: anyị zitere gị nkwenye.",
  balanceMessage:
    "Ego wallet gị: *{balance}*\n\nTinye ego na wallet iji zụta ọkụ na otu pịa.",
  noTransactions: "Enweghị azụmahịa ọkụ ugbu a.",
  recentTransactions: "*Azụmahịa Na-adịbeghị Anya*\n\n{lines}",
  settingUpWallet: "Na-ahazi akaụntụ wallet gị...",
  walletSetupFailed: "Enweghị ike ịhazi akaụntụ wallet. Biko nwaa ọzọ ma emechaa.",
  fundWalletTitle: "*Tinye Ego na Wallet*",
  fundWalletBody:
    "Nyefee ego ọ bụla na:\n\nBank: *{bank}*\nAkaụntụ: *{account}*\n\nA na-etinye ego ozugbo. Ego kacha nta bụ ₦100.\n\nMgbe ị mechara, pịa *Zụta Ọkụ*.",
  payTransferTitle: "*Kwụọ {amount} site na Nyefee Bank*",
  payTransferBody:
    "Bank: *{bank}*\nAkaụntụ: *{account}*\n\nNyefee *ego ahụ kpọmkwem* site na app banki gị. Token gị ga-abịa ozugbo.\n\nRef: {ref}\n\nAkaụntụ a na-egwụ n'ime nkeji 30.",
  insufficientBalance: "Ego wallet ezughị.",
  paymentFailed: "Ịkwụ ụgwọ dara. Ego wallet ezughị.",
  allSetOrder:
    "Ọ dịla mma! Iwu gị:\n\nDISCO: {disco}\nMita: {meter}\nOnye ahịa: {customer}\nEgo: *{amount}*",
  selectLanguage: "Họrọ asụsụ gị / Choose your language:",
  languageChanged: "Emelitere asụsụ gaa *{language}* ✅",
  tokenDelivered:
    "*Enyere Token Ọkụ* ⚡\n\nDISCO: {disco}\nMita: {meter}\nEgo: {amount}{units}\n*Token:*\n{token}\n\nRef: {ref}\n\nKpọọ *100# na mita gị iji tinye.",
  billSuccess:
    "*Ịkwụ Ụgwọ Bill Gara Nkeọma* ✅\n\nDISCO: {disco}\nMita: {meter}\nOnye ahịa: {customer}\nEgo: {amount}\n\nRef: {ref}\n\nDaalụ maka iji iwulo!",
  transactionError: "Njehie azụmahịa: enweghị ozi zuru ezu. Kpọtụrụ nkwado.",
  failedVendRefund: "Enyereghị token. Ego *{amount}* laghachiri na wallet gị.\n\nRef: {ref}",
  failedVendPending:
    "Anyị natara ego gị mana enweghị ike inye {type} gị ugbu a.\n\nRef: {ref}\n\nNdị otu anyị agọnarị.",
  paymentReceived: "An natala ego! Na-ahazi ịzụta ọkụ gị...",
  walletFunded:
    "*Ego Etinyere na Wallet* ✅\n\nEgo: {amount}\nEgo ọhụrụ: *{balance}*\n\nỊ nwere ike ịzụta ọkụ ozugbo site na wallet gị.",
  meterVerificationFailed: "Enyocha mita dara.",
  selectPrepaidPostpaid: "Biko họrọ prepaid ma ọ bụ postpaid.",
  gotItBuyElectricity: "Ọ dị mma — ị chọrọ ịzụta ọkụ. Kedu DISCO ị nọ?",
  electricityFlowHeader: "Zụta ọkụ",
  electricityFlowBody: "Dejupụta DISCO gị, ụdị mita, nọmba mita, na ego n'otu fọm.",
  electricityFlowFooter: "A ga-enyere gị token ebe a mgbe ị gwụchara ịkwụ ụgwọ",
  electricityFlowCta: "Zụta token",
  electricityFlowInvalid: "Azịza fọm ahụ adịghị zuru oke. Biko nwaa ọzọ.",
  prepaidOrPostpaid: "{disco} — mita prepaid ma ọ bụ postpaid?",
  chooseAmount: "Họrọ Ego",
  wrongMeter: "Mita Ezighi Ezi",
};

const ha: Catalog = {
  ...en,
  welcomePersonal:
    "Sannu *{name}*! 👋\n\nBarka da zuwa *iwulo* ⚡\n\nBiya wutar lantarki, sayi airtime, ko data — duka a WhatsApp.\n\nMa'auni na wallet: *{balance}*",
  welcomeGeneric:
    "Sannu! 👋\n\nBarka da zuwa *iwulo* ⚡\n\nBiya wutar lantarki, sayi airtime, ko data — duka a WhatsApp.\n\nMa'auni na wallet: *{balance}*",
  whatWouldYouLike: "Me kuke so ku yi yau? Zaɓi zaɓi a ƙasa.",
  tip: '_Shawara: rubuta kamar "Sayi wutar ₦5000 prepaid IKEDC mita 04212345678" — ko rubuta *menu*, *soke*, ko *taimako*._',
  navigationHint:
    "_Kuskure? Rubuta *menu*, *soke*, ko *taimako*. Kuna iya canza zuwa airtime ko data a kowane lokaci._",
  navigationPrompt: "Kuna so ku komawa ko canza?",
  walletBalance: "Ma'auni na wallet: *{balance}*",
  servicesOptions: "Sayi Sabis",
  servicesMenu: "Wuta, airtime da data:",
  moreOptions: "Ƙarin zaɓuɓɓuka:",
  buyElectricity: "Sayi Wuta",
  checkBalance: "Duba Kudi",
  fundWallet: "Cika Wallet",
  history: "Tarihi",
  help: "Taimako",
  changeLanguage: "Harshe",
  cancel: "Soke",
  prepaid: "Prepaid",
  postpaid: "Postpaid",
  selectDisco: "Zaɓi kamfanin wutar lantarki (DISCO):",
  chooseDisco: "Zaɓi DISCO",
  selectDiscoHint: 'Zaɓi DISCO daga jerin, ko rubuta kamar "IKEDC" ko "Ibadan".',
  invalidDisco: "DISCO bai dace ba. Sake gwadawa.",
  meterTypePrompt: "Wane irin mita kuke da shi?",
  enterMeter: "Da fatan za a shigar da lambar mita *{meterType}* don {disco}:",
  enterMeterAgain: "Sake shigar da lambar mita, ko danna Soke.",
  invalidMeter: "Lambar mita bai dace ba. Shigar da lamba mai inganci.",
  verifyingMeter: "Ana tabbatar da lambar mita...",
  meterVerified:
    "*An Tabbatar da Mita*\n\nSuna: {name}\nDISCO: {disco}\nMita: {meter}\nNau'i: {type}{address}",
  yesContinue: "Ee, Ci gaba",
  reenterMeter: "Sake Shigarwa",
  confirmMeter: "Tabbatar ko sake shigar da lambar mita.",
  enterAmount: "Nawa kuke so ku {action}?",
  orChoose: "Ko zaɓi:",
  customAmount: "Adadin Kanka",
  minimumAmount: "Mafi ƙarancin adadi shine ₦100. Shigar da adadi mai inganci.",
  orderSummary:
    "*Taƙaitaccen Oda*\n\nDISCO: {disco}\nMita: {meter}\nAbokin ciniki: {customer}\nNau'i: {type}\nAdadi: *{amount}*\n\nMa'auni na wallet: {balance}",
  payFromWallet: "Biya daga Wallet",
  payTransfer: "Canja Banki",
  payViaTransfer: "Biya ta Canja",
  fundWalletFirst: "Cika Wallet Da Farko",
  canPayFromWallet: "\n\nKuna iya biya daga wallet nan take.",
  insufficientWallet: "\n\nMa'auni bai isa ba. Biya ta canja banki.",
  choosePayment: "Da fatan za a zaɓi hanyar biyan kuɗi.",
  processing: "Ana sarrafa sayen wutar lantarki...",
  waitingTransfer:
    "Ana jiran canjin kuɗi. Za mu sanar da ku da zarar an tabbatar.\n\nDanna *Sayi Wuta* idan kun shirya, ko *Soke*.",
  orderProcessing: "Ana sarrafa odar ku. Da fatan a jira...",
  cancelled: "An soke. Komawa babban menu.",
  errorGeneric: "Wani abu ya faru. Sake gwadawa ko rubuta *taimako*.",
  helpText:
    "*Taimakon iwulo*\n\n1. Danna *Sayi Wuta*\n2. Zaɓi DISCO\n3. Zaɓi prepaid ko postpaid\n4. Shigar da lambar mita\n5. Tabbatar da biya\n\nPrepaid: kuna karɓar alama nan take.\nPostpaid: za a aika muku da tabbaci.",
  balanceMessage:
    "Ma'auni na wallet: *{balance}*\n\nCika wallet don sayen wutar lantarki da danna guda.",
  noTransactions: "Babu cinikin wutar lantarki tukuna.",
  recentTransactions: "*Cinikayya na Kwanan Nan*\n\n{lines}",
  settingUpWallet: "Ana saita asusun wallet...",
  walletSetupFailed: "Ba a iya saita asusun wallet ba. Sake gwadawa daga baya.",
  fundWalletTitle: "*Cika Wallet*",
  fundWalletBody:
    "Canja kowane adadi zuwa:\n\nBanki: *{bank}*\nAsusu: *{account}*\n\nAna ƙara kuɗi ta atomatik. Mafi ƙarancin sayayya shine ₦100.\n\nBayan haka, danna *Sayi Wuta*.",
  payTransferTitle: "*Biya {amount} ta Canja Banki*",
  payTransferBody:
    "Banki: *{bank}*\nAsusu: *{account}*\n\nCanja *adadin daidai* daga app na banki. Alamar ku za ta iso ta atomatik.\n\nRef: {ref}\n\nWannan asusu yana ƙarewa cikin minti 30.",
  insufficientBalance: "Ma'auni bai isa ba.",
  paymentFailed: "Biyan kuɗi ya gaza. Ma'auni bai isa ba.",
  allSetOrder:
    "An shirya! Odar ku:\n\nDISCO: {disco}\nMita: {meter}\nAbokin ciniki: {customer}\nAdadi: *{amount}*",
  selectLanguage: "Zaɓi harshenka / Choose your language:",
  languageChanged: "An sabunta harshe zuwa *{language}* ✅",
  tokenDelivered:
    "*An Isar da Alamar Wuta* ⚡\n\nDISCO: {disco}\nMita: {meter}\nAdadi: {amount}{units}\n*Alama:*\n{token}\n\nRef: {ref}\n\nKira *100# a mitar ku don loda.",
  billSuccess:
    "*Biyan Bill Ya Yi Nasara* ✅\n\nDISCO: {disco}\nMita: {meter}\nAbokin ciniki: {customer}\nAdadi: {amount}\n\nRef: {ref}\n\nNa gode da amfani da iwulo!",
  transactionError: "Kuskuren ciniki: bayanan bai cika ba. Tuntubi tallafi.",
  failedVendRefund: "Ba a iya isar da alama ba. An mayar da *{amount}* zuwa wallet.\n\nRef: {ref}",
  failedVendPending:
    "Mun karɓi kuɗin ku amma ba mu iya isar da {type} ba tukuna.\n\nRef: {ref}\n\nAn sanar da ƙungiyarmu.",
  paymentReceived: "An karɓi kuɗi! Ana sarrafa sayen wutar lantarki...",
  walletFunded:
    "*An Cika Wallet* ✅\n\nAdadi: {amount}\nSabon ma'auni: *{balance}*\n\nKuna iya sayen wutar lantarki nan take daga wallet.",
  meterVerificationFailed: "Tabbatar da mita ta gaza.",
  selectPrepaidPostpaid: "Da fatan za a zaɓi prepaid ko postpaid.",
  gotItBuyElectricity: "An fahimta — kuna so ku sayi wuta. Wane DISCO kuke?",
  electricityFlowHeader: "Sayi wuta",
  electricityFlowBody: "Cika DISCO, nau'in mita, lambar mita, da adadin ku a cikin fom ɗaya.",
  electricityFlowFooter: "Za a turo muku token anan bayan biyan kuɗi",
  electricityFlowCta: "Sayi token",
  electricityFlowInvalid: "Amsar fom ba ta cika ba. Da fatan za a sake gwadawa.",
  prepaidOrPostpaid: "{disco} — mita prepaid ko postpaid?",
  chooseAmount: "Zaɓi Adadi",
  wrongMeter: "Mita Ba Daidai Ba",
};

const pcm: Catalog = {
  ...en,
  welcomePersonal:
    "How far *{name}*! 👋\n\n*iwulo* — your family finance assistant for WhatsApp.\n\nBudget together · log any expense · pay bills when you need\n\n💳 Wallet · *{balance}*",
  welcomeGeneric:
    "How far! 👋\n\n*iwulo* — your family finance assistant for WhatsApp.\n\nBudget together · log any expense · pay bills when you need\n\n💳 Wallet · *{balance}*",
  whatWouldYouLike: "Wetin you wan do today? Pick one option below.",
  tip: '_Tip: type am like "Buy ₦5000 prepaid IKEDC meter 04212345678" — or type *menu*, *cancel*, or *help*._',
  navigationHint:
    "_Wrong step? Type *menu*, *cancel*, or *help*. You fit switch to airtime or data anytime._",
  navigationPrompt: "You wan go back or switch?",
  walletBalance: "Wallet balance: *{balance}*",
  servicesOptions: "Buy Services",
  servicesMenu: "Light, airtime & data:",
  moreOptions: "More options:",
  buyElectricity: "Buy Light",
  checkBalance: "Check Balance",
  fundWallet: "Fund Wallet",
  history: "History",
  help: "Help",
  changeLanguage: "Language",
  cancel: "Cancel",
  prepaid: "Prepaid",
  postpaid: "Postpaid",
  selectDisco: "Choose your DISCO (NEPA company):",
  chooseDisco: "Pick DISCO",
  selectDiscoHint: 'Pick DISCO from list, or type like "IKEDC" or "Ibadan".',
  invalidDisco: "DISCO no correct. Try again abeg.",
  meterTypePrompt: "Which meter you get?",
  enterMeter: "Abeg enter your *{meterType}* meter number for {disco}:",
  enterMeterAgain: "Enter meter number again, or tap Cancel.",
  invalidMeter: "Meter number no correct. Enter valid one.",
  verifyingMeter: "Dey check meter number...",
  meterVerified:
    "*Meter Don Confirm*\n\nName: {name}\nDISCO: {disco}\nMeter: {meter}\nType: {type}{address}",
  yesContinue: "Yes, Continue",
  reenterMeter: "Enter Again",
  confirmMeter: "Confirm am or enter meter again.",
  enterAmount: "How much light you wan {action}?",
  orChoose: "Or choose:",
  customAmount: "Your Amount",
  minimumAmount: "Minimum na ₦100. Enter correct amount.",
  orderSummary:
    "*Order Summary*\n\nDISCO: {disco}\nMeter: {meter}\nCustomer: {customer}\nType: {type}\nAmount: *{amount}*\n\nWallet balance: {balance}",
  payFromWallet: "Pay from Wallet",
  payTransfer: "Bank Transfer",
  payViaTransfer: "Pay by Transfer",
  fundWalletFirst: "Fund Wallet First",
  canPayFromWallet: "\n\nYou fit pay from wallet sharp sharp.",
  insufficientWallet: "\n\nWallet money no reach. Pay by bank transfer.",
  choosePayment: "Abeg choose how you wan pay.",
  processing: "Dey process your light purchase...",
  waitingTransfer:
    "Dey wait for your transfer. We go notify you once e confirm.\n\nTap *Buy Light* when ready, or *Cancel*.",
  orderProcessing: "Your order dey process. Abeg wait...",
  cancelled: "Don cancel. Back to main menu.",
  errorGeneric: "Something spoil. Try again or type *help*.",
  helpText:
    "*iwulo Help*\n\n1. Tap *Buy Light*\n2. Choose your DISCO\n3. Pick prepaid or postpaid\n4. Enter meter number\n5. Confirm and pay\n\nPrepaid: token go drop sharp.\nPostpaid: we go send confirmation.",
  balanceMessage:
    "Your wallet balance: *{balance}*\n\nFund wallet make you buy light with one tap.",
  noTransactions: "You never buy light before.",
  recentTransactions: "*Recent Transactions*\n\n{lines}",
  settingUpWallet: "Dey set up your wallet account...",
  walletSetupFailed: "Wallet setup fail. Try again later abeg.",
  fundWalletTitle: "*Fund Your Wallet*",
  fundWalletBody:
    "Transfer any amount go:\n\nBank: *{bank}*\nAccount: *{account}*\n\nMoney go enter automatic. Minimum buy na ₦100.\n\nAfter, tap *Buy Light* continue.",
  payTransferTitle: "*Pay {amount} by Bank Transfer*",
  payTransferBody:
    "Bank: *{bank}*\nAccount: *{account}*\n\nTransfer the *exact amount* from your bank app. Token go drop once payment confirm.\n\nRef: {ref}\n\nAccount go expire in 30 minutes.",
  insufficientBalance: "Wallet money no reach.",
  paymentFailed: "Payment fail. Wallet money no reach.",
  allSetOrder:
    "E don set! Your order:\n\nDISCO: {disco}\nMeter: {meter}\nCustomer: {customer}\nAmount: *{amount}*",
  selectLanguage: "Choose language wey you want:",
  languageChanged: "Language don change to *{language}* ✅",
  tokenDelivered:
    "*Light Token Don Land* ⚡\n\nDISCO: {disco}\nMeter: {meter}\nAmount: {amount}{units}\n*Token:*\n{token}\n\nRef: {ref}\n\nDial *100# for your meter load am.",
  billSuccess:
    "*Bill Payment Don Work* ✅\n\nDISCO: {disco}\nMeter: {meter}\nCustomer: {customer}\nAmount: {amount}\n\nRef: {ref}\n\nThank you for using iwulo!",
  transactionError: "Transaction wahala: details no complete. Contact support.",
  failedVendRefund: "Token no drop. We don refund *{amount}* to your wallet.\n\nRef: {ref}",
  failedVendPending:
    "We collect your money but token no drop yet.\n\nRef: {ref}\n\nOur team don get alert.",
  paymentReceived: "Payment don enter! Dey process your light...",
  walletFunded:
    "*Wallet Don Get Money* ✅\n\nAmount: {amount}\nNew balance: *{balance}*\n\nYou fit buy light sharp from wallet now.",
  meterVerificationFailed: "Meter verification fail.",
  selectPrepaidPostpaid: "Abeg pick prepaid or postpaid.",
  gotItBuyElectricity: "I hear you — you wan buy light. Which DISCO you dey?",
  electricityFlowHeader: "Buy light",
  electricityFlowBody: "Fill your DISCO, meter type, meter number, and amount for one form.",
  electricityFlowFooter: "We go send token here after you pay",
  electricityFlowCta: "Buy token",
  electricityFlowInvalid: "That form no complete. Abeg try again.",
  prepaidOrPostpaid: "{disco} — prepaid or postpaid meter?",
  chooseAmount: "Pick Amount",
  wrongMeter: "Wrong Meter",
  householdExpenseFoundTitle: "*E fit be household expense*",
  householdExpenseCardHint: "Add am to your family ledger?",
  householdExpenseAddAction: "Add am",
  householdExpenseEditAction: "Edit am",
  householdExpenseIgnoreAction: "Ignore",
  householdExpenseAdded:
    "I don add *{amount}* for *{category}* to your family ledger.",
  householdExpenseIgnored: "No wahala, I no go add am.",
  householdExpensePromptEditAmount:
    "Send the correct amount (e.g. *₦12,500* or *12500*).",
  householdExpensePromptEditCategory:
    "Wetin be the category? (e.g. *Groceries*, *Transport*, *Rent*)",
  householdExpenseNeedHousehold:
    "You never join family group. Go *Plan* menu create or join one first.",
  householdPartnerNotified:
    "🏠 *{payer}* just log *{amount}* for *{category}* for una ledger.",
  householdPartnerPaid:
    "🏠 *{payer}* just pay *{amount}* for *{category}* — e dey for una ledger.",
  householdLedgerEmpty:
    "No expense dey yet. Forward any WhatsApp message with amount here, or type `log ₦X for Y`.",
};

export const catalogs: Record<Language, Catalog> = { en, yo, ig, ha, pcm };

export type { Catalog };
