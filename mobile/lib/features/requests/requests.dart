import 'package:flutter/foundation.dart';

import '../../core/api_client.dart';
import '../../core/models.dart';

/// Players a recruiter asked this scout to go and see, and the ones he asked others to see.
class Requests extends ChangeNotifier {
  Requests(this._api);

  final ApiClient _api;

  List<ObservationRequest> items = const [];

  List<ObservationRequest> get toSee => [for (final r in items) if (r.received && r.open) r];

  Future<void> load() async {
    try {
      items = [for (final r in await _api.kept<List<dynamic>>('/observation-requests')) ObservationRequest.fromJson(r as Json)];
    } on ApiError catch (e) {
      if (e.status != 404) rethrow; // a server from before the requests: there are none
      items = const [];
    }
    notifyListeners();
  }

  /// Throws [ApiError] when the server did not take it.
  Future<void> decline(ObservationRequest request, String reason) async {
    await _api.post<Object?>('/observation-requests/${request.id}/decline', {'reason': reason});
    items = [for (final r in items) if (r.id != request.id) r];
    notifyListeners();
  }

  void clear() {
    items = const [];
    notifyListeners();
  }
}
