package com.scouthub.dashboards;

/** Invalid filter on /dashboards (unknown position). */
public class DashboardQueryException extends RuntimeException {

    public DashboardQueryException(String message) {
        super(message);
    }
}
