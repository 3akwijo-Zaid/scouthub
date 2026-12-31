import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import 'report_form.dart';
import 'reports.dart';

/// The scouting reports, searchable and paged; [playerId] narrows the list to one player.
class ReportsPage extends StatefulWidget {
  const ReportsPage({super.key, this.playerId, this.playerName});

  final int? playerId;
  final String? playerName;

  @override
  State<ReportsPage> createState() => _ReportsPageState();
}

class _ReportsPageState extends State<ReportsPage> {
  final _search = TextEditingController();
  Timer? _debounce;
  String _q = '';
  final _reports = <ReportSummary>[];
  int _total = 0;
  int _page = 0;
  bool _loading = false, _more = false, _failed = false, _end = false;

  ApiClient get _api => Services.of(context).api;

  @override
  void initState() {
    super.initState();
    _load(reset: true);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load({bool reset = false, bool more = false}) async {
    if (more ? _more || _end : _loading) return;
    setState(() {
      if (more) {
        _more = true;
      } else {
        _loading = true;
        _failed = false;
        if (reset) {
          _reports.clear();
          _page = 0;
          _end = false;
        }
      }
    });
    try {
      final page = await listReports(_api, q: _q, playerId: widget.playerId, page: _page, size: 20);
      if (!mounted) return;
      setState(() {
        _reports.addAll(page.content);
        _total = page.totalItems;
        _end = page.content.length < 20 || _reports.length >= page.totalItems;
        _page++;
        _loading = false;
        _more = false;
      });
    } on ApiError catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _more = false;
        _failed = true;
      });
      toast(context, e.message);
    }
  }

  void _typed(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      _q = v.trim();
      _load(reset: true);
    });
  }

  Future<void> _write() async {
    final created = await showReportForm(context, playerId: widget.playerId);
    if (created != null && mounted) {
      toast(context, 'Rapport enregistré. Copilot peut maintenant le citer.');
      _load(reset: true);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      backgroundColor: Colors.transparent,
      surfaceTintColor: Colors.transparent,
      leading: IconButton(tooltip: 'Retour', icon: const Icon(Icons.arrow_back_rounded), onPressed: () => context.pop()),
      title: Text(widget.playerName == null ? 'Rapports' : 'Rapports de ${widget.playerName}'),
      actions: [IconButton(tooltip: 'Écrire un rapport', onPressed: _write, icon: const Icon(Icons.edit_note_rounded, color: Night.accent))],
    ),
    body: SafeArea(
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 0, 18, 8),
            child: TextField(
              controller: _search,
              onChanged: _typed,
              decoration: const InputDecoration(hintText: 'Chercher dans les rapports', prefixIcon: Icon(Icons.search_rounded)),
            ),
          ),
          Expanded(
            child: _loading && _reports.isEmpty
                ? const Center(child: CircularProgressIndicator(color: Night.accent))
                : _failed && _reports.isEmpty
                ? Empty(title: 'Rien n’est arrivé', text: 'Les rapports n’ont pas pu être chargés.', action: OutlinedButton(onPressed: () => _load(reset: true), child: const Text('Réessayer')))
                : _reports.isEmpty
                ? Empty(
                    title: widget.playerId == null ? 'Aucun rapport' : 'Personne n’a encore écrit sur ce joueur',
                    text: 'Écrivez une observation : Copilot pourra ensuite y répondre.',
                    action: FilledButton(onPressed: _write, child: const Text('Écrire un rapport')),
                  )
                : RefreshIndicator(
                    color: Night.accent,
                    onRefresh: () => _load(reset: true),
                    child: ListView.builder(
                      padding: const EdgeInsets.fromLTRB(18, 4, 18, 24),
                      itemCount: _reports.length + (_end ? 0 : 1),
                      itemBuilder: (context, i) {
                        if (i == _reports.length) {
                          if (!_more) _load(more: true);
                          return const Padding(padding: EdgeInsets.all(18), child: Center(child: CircularProgressIndicator(color: Night.accent)));
                        }
                        final r = _reports[i];
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: Panel(
                            padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                            onTap: () async {
                              await context.push('/rapports/${r.id}');
                              _load(reset: true);
                            },
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(r.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(16.5, weight: 760, height: 1.3)),
                                const SizedBox(height: 6),
                                Text(
                                  [
                                    f.day(r.createdAt),
                                    if (r.authorEmail != null) r.authorEmail!,
                                    f.plural(r.chunks, 'passage indexé', 'passages indexés'),
                                  ].join(' · '),
                                  style: type(13, color: Night.muted),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
          ),
          if (!_end && _reports.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text('${f.plural(_reports.length, 'rapport', 'rapports')} · $_total au total', style: type(12.5, color: Night.muted)),
            ),
        ],
      ),
    ),
  );
}
