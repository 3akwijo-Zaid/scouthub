import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:sensors_plus/sensors_plus.dart';

/// How the phone is held, from -1 to 1 on each axis, smoothed. What the mouse does on the web app, the hand does here.
class Tilt extends ValueNotifier<Offset> {
  Tilt() : super(Offset.zero);

  StreamSubscription<AccelerometerEvent>? _sensor;

  /// The angle at which people read: held at about 40 degrees, the picture is at rest.
  static const _rest = 6.3;

  void start() {
    _sensor ??= accelerometerEventStream(samplingPeriod: SensorInterval.gameInterval).listen(
      (e) {
        final goal = Offset((-e.x / 5).clamp(-1.0, 1.0), ((e.y - _rest) / 5).clamp(-1.0, 1.0));
        final next = Offset.lerp(value, goal, 0.09)!;
        if ((next - value).distanceSquared > 1e-6) value = next;
      },
      onError: (Object _) {}, // no accelerometer: everything stays at rest
      cancelOnError: true,
    );
  }

  void stop() {
    _sensor?.cancel();
    _sensor = null;
  }

  @override
  void dispose() {
    stop();
    super.dispose();
  }
}

/// True when the person asked the system for less motion: pictures then stand still, already finished.
bool calm(BuildContext context) => MediaQuery.disableAnimationsOf(context);
