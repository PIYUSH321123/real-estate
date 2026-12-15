export interface MarketingProvider {
    connect(): Promise<unknown> | unknown;

    disconnect(): Promise<unknown> | unknown;

    createCampaign(): Promise<unknown> | unknown;

    updateCampaign(): Promise<unknown> | unknown;

    pauseCampaign(): Promise<unknown> | unknown;

    deleteCampaign(): Promise<unknown> | unknown;

    getCampaign(): Promise<unknown> | unknown;

    getInsights(): Promise<unknown> | unknown;

    uploadCreative(): Promise<unknown> | unknown;
}
