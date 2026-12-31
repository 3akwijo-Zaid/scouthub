import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';

/// A team the reader follows, and when it plays next.
class FollowedClub {
  const FollowedClub({required this.id, required this.name, this.next});

  factory FollowedClub.fromJson(Json j) =>
      FollowedClub(id: (j['id'] as num).toInt(), name: j['name'] as String, next: j['nextMatch'] == null ? null : MatchInfo.fromJson(j['nextMatch'] as Json));

  final int id;
  final String name;
  final MatchInfo? next;
}

Future<List<FollowedClub>> loadClubs(ApiClient api) async => [for (final c in await api.kept<List<dynamic>>('/followed-clubs')) FollowedClub.fromJson(c as Json)];

/// Follow a team, or stop: its matches and its results arrive with the alerts.
class FollowClubButton extends StatefulWidget {
  const FollowClubButton({super.key, required this.id, required this.name});

  final int id;
  final String name;

  @override
  State<FollowClubButton> createState() => _FollowClubButtonState();
}

class _FollowClubButtonState extends State<FollowClubButton> {
  bool? _on;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    try {
      final all = await loadClubs(Services.of(context).api);
      if (mounted) setState(() => _on = all.any((c) => c.id == widget.id));
    } on ApiError {
      // an older server: no button
    }
  }

  Future<void> _toggle() async {
    final services = Services.of(context), on = _on!, name = f.club(widget.name);
    HapticFeedback.lightImpact();
    setState(() => _on = !on);
    final done = await attempt(context, () => on ? services.api.delete<Object?>('/followed-clubs/${widget.id}') : services.api.put<Object?>('/followed-clubs/${widget.id}'));
    if (!mounted) return;
    if (!done) return setState(() => _on = on);
    toast(context, on ? 'Vous ne suivez plus $name.' : 'Vous suivez $name. Ses matchs et ses résultats arrivent dans vos alertes.');
  }

  @override
  Widget build(BuildContext context) {
    final on = _on;
    if (on == null) return const SizedBox.shrink();
    return OutlinedButton.icon(
      onPressed: _toggle,
      icon: Icon(on ? Icons.notifications_active_rounded : Icons.notifications_none_rounded, color: on ? Night.accent : Night.fg),
      label: Text(on ? 'Équipe suivie' : 'Suivre cette équipe'),
    );
  }
}
