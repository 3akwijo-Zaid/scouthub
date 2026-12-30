package com.scouthub.observations;

import org.junit.jupiter.api.Test;

import java.util.Base64;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ObservationServiceTest {

    private static String base64(int... bytes) {
        byte[] b = new byte[bytes.length];
        for (int i = 0; i < b.length; i++) {
            b[i] = (byte) bytes[i];
        }
        return Base64.getEncoder().encodeToString(b);
    }

    @Test
    void theTypeOfAPhotoComesFromItsBytes() {
        assertNull(ObservationService.decode(" "));
        assertEquals("image/jpeg", ObservationService.decode(base64(0xFF, 0xD8, 0xFF, 0xE0)).type());
        assertEquals("image/png", ObservationService.decode(base64(0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0)).type());
        assertThrows(ObservationException.class, () -> ObservationService.decode(base64('<', 's', 'v', 'g', '>')));
        assertThrows(ObservationException.class, () -> ObservationService.decode("pas du base64 !"));
        byte[] heavy = new byte[ObservationService.MAX_PHOTO_BYTES + 1];
        heavy[0] = (byte) 0xFF;
        heavy[1] = (byte) 0xD8;
        heavy[2] = (byte) 0xFF;
        assertThrows(ObservationException.class, () -> ObservationService.decode(Base64.getEncoder().encodeToString(heavy)));
    }
}
