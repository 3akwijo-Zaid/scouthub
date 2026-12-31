import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../requests/ticket.dart';
import 'observation_card.dart';

/// The scout's notebook: what still waits in the phone, then what the server has.
class NotebookPage extends StatelessWidget {
  const NotebookPage({super.key});

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context), box = services.outbox;
    return SafeArea(
      bottom: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Padding(padding: EdgeInsets.fromLTRB(18, 10, 18, 8), child: StretchTitle('Carnet', size: 34)),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 0, 18, 12),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => context.push('/copilot'),
                    icon: const Icon(Icons.auto_awesome_rounded, size: 17),
                    label: const Text('Copilot'),
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42), padding: const EdgeInsets.symmetric(horizontal: 10), textStyle: type(13.5, weight: 700)),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => context.push('/rapports'),
                    icon: const Icon(Icons.library_books_rounded, size: 17),
                    label: const Text('Rapports'),
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42), padding: const EdgeInsets.symmetric(horizontal: 10), textStyle: type(13.5, weight: 700)),
                  ),
                ),
              ],
            ),
          ),
          ListenableBuilder(listenable: box, builder: (context, _) => _Waiting(waiting: box.waiting)),
          Expanded(
            child: Loader<List<Observation>>(
              refresh: _Sent(services),
              load: () async {
                final page = await services.api.get<Json>('/observations', query: {'mine': true, 'size': 50});
                return [for (final o in page['content'] as List) Observation.fromJson(o as Json)];
              },
              builder: (context, sent, reload) => RefreshIndicator(
                color: Night.accent,
                backgroundColor: Night.raised,
                onRefresh: () async {
                  await box.flush();
                  await services.requests.load().catchError((Object _) {});
                  await reload();
                },
                child: ListenableBuilder(
                  listenable: services.requests,
                  builder: (context, _) => sent.isEmpty
                    ? ListView(
                        children: [
                          _Tickets(services.requests.toSee),
                          if (services.requests.toSee.isEmpty)
                          Empty(
                            title: 'Votre carnet est vide',
                            text: 'Au stade, notez un joueur en moins d’une minute : cinq notes, ses zones, une photo. Ça marche aussi sans réseau.',
                            action: FilledButton(onPressed: () => context.push('/observer'), child: const Text('Observer un joueur')),
                          ),
                        ],
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.fromLTRB(18, 0, 18, 24),
                        itemCount: sent.length + 1,
                        separatorBuilder: (_, i) => SizedBox(height: i == 0 ? 0 : 12),
                        itemBuilder: (context, i) => i == 0 ? _Tickets(services.requests.toSee, margin: 0) : ObservationCard(observation: sent[i - 1]),
                      ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Where recruiters send him.
class _Tickets extends StatelessWidget {
  const _Tickets(this.requests, {this.margin = 18});

  final List<ObservationRequest> requests;
  final double margin;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.symmetric(horizontal: margin),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final r in requests)
          Padding(
            key: ValueKey(r.id),
            padding: const EdgeInsets.only(bottom: 18),
            child: Ticket(
              request: r,
              onTorn: () => context.push('/observer', extra: r),
              onDecline: () async {
                final reason = await askReason(context, r.requester);
                if (reason == null || !context.mounted) return;
                if (await attempt(context, () => Services.of(context).requests.decline(r, reason)) && context.mounted) toast(context, '${r.requester} est prévenu.');
              },
            ),
          ),
      ],
    ),
  );
}

/// Notifies only when the server has received something new, not at each change of the box.
class _Sent extends ChangeNotifier {
  _Sent(this._services) : _count = _services.outbox.sent {
    _services.outbox.addListener(_check);
  }

  final Services _services;
  int _count;

  void _check() {
    if (_services.outbox.sent == _count) return;
    _count = _services.outbox.sent;
    notifyListeners();
  }

  @override
  void removeListener(VoidCallback listener) {
    super.removeListener(listener);
    if (!hasListeners) _services.outbox.removeListener(_check);
  }
}

class _Waiting extends StatelessWidget {
  const _Waiting({required this.waiting});

  final List<Observation> waiting;

  @override
  Widget build(BuildContext context) {
    if (waiting.isEmpty) return const SizedBox.shrink();
    final box = Services.of(context).outbox;
    final refused = waiting.where((o) => o.error != null).toList();
    return Padding(
      padding: const EdgeInsets.fromLTRB(18, 0, 18, 14),
      child: Panel(
        color: Night.raised,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(Icons.cloud_upload_outlined, color: Night.warn),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    waiting.length == 1 ? '1 observation attend dans le téléphone' : '${waiting.length} observations attendent dans le téléphone',
                    style: type(15.5, weight: 720, height: 1.3),
                  ),
                ),
                TextButton(onPressed: box.flush, child: const Text('Envoyer')),
              ],
            ),
            for (final o in waiting.take(3)) Padding(padding: const EdgeInsets.only(left: 36, top: 2), child: Text(o.playerName, style: type(14, color: Night.muted))),
            for (final o in refused)
              Padding(
                padding: const EdgeInsets.only(left: 36, top: 8),
                child: Row(
                  children: [
                    Expanded(child: Text('${o.playerName} : ${o.error}', style: type(14, color: Night.down, height: 1.35))),
                    TextButton(onPressed: () => box.discard(o), child: const Text('Supprimer')),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}
