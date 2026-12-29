package com.scouthub.alerts;

import com.scouthub.alerts.AlertRepository.PendingAlert;

/** Sends a stored alert to the push pipeline. Throws if the message could not be sent. */
public interface AlertPublisher {

    void publish(PendingAlert alert);
}
