/* ================================================================
   AG&P INTERNTRACK - APPLICATION LOGIC
   ================================================================ */

class InternTrackApp {
    constructor() {
        this.currentView = 'dashboard';
        this.interns = [];
        this.attendanceData = [];
        this.editingInternId = null;
        this.confirmCallback = null;
        
        this.init();
    }

    init() {
        this.attachEventListeners();
        this.showView('dashboard');
        this.loadDashboard();
        this.setupAutoRefresh();
    }

    attachEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                const view = item.dataset.view;
                this.navigateTo(view);
            });
        });

        // Dashboard
        document.getElementById('export-csv-btn')?.addEventListener('click', () => this.exportCSV());

        // Scan
        document.getElementById('scan-btn')?.addEventListener('click', () => this.scan());
        document.getElementById('barcode-input')?.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.scan();
            }
        });

        // Interns
        document.getElementById('add-intern-btn')?.addEventListener('click', () => this.showInternForm());
        document.getElementById('intern-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveIntern();
        });
        document.getElementById('close-form')?.addEventListener('click', () => this.hideInternForm());
        document.getElementById('form-cancel')?.addEventListener('click', () => this.hideInternForm());
        document.getElementById('interns-search')?.addEventListener('input', (e) => this.filterInterns(e.target.value));

        // Attendance filters
        document.getElementById('filter-date')?.addEventListener('change', () => this.loadAttendance());
        document.getElementById('filter-intern')?.addEventListener('change', () => this.loadAttendance());

        // Modal
        document.getElementById('modal-overlay')?.addEventListener('click', () => this.hideModal());
        document.getElementById('modal-cancel')?.addEventListener('click', () => this.hideModal());
        document.getElementById('modal-confirm')?.addEventListener('click', () => {
            if (this.confirmCallback) {
                this.confirmCallback();
            }
            this.hideModal();
        });
    }

    setupAutoRefresh() {
        // Refresh dashboard every 30 seconds
        setInterval(() => {
            if (this.currentView === 'dashboard') {
                this.loadDashboard();
            }
        }, 30000);
    }

    // ================================================================
    // NAVIGATION
    // ================================================================

    navigateTo(view) {
        this.showView(view);
        
        // Update active nav item
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.toggle('active', item.dataset.view === view);
        });

        // Load view-specific data
        if (view === 'interns') {
            this.loadInterns();
        } else if (view === 'attendance') {
            this.loadAttendance();
        } else if (view === 'scan') {
            document.getElementById('barcode-input')?.focus();
        }
    }

    showView(viewName) {
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        document.getElementById(`view-${viewName}`)?.classList.add('active');
        
        let title = 'Dashboard';
        if (viewName === 'scan') title = 'Quick Scan';
        if (viewName === 'interns') title = 'Manage Interns';
        if (viewName === 'attendance') title = 'Attendance Log';
        if (viewName === 'reports') title = 'Reports & Export';
        
        document.getElementById('page-title').textContent = title;
        this.currentView = viewName;
    }

    // ================================================================
    // DASHBOARD
    // ================================================================

    async loadDashboard() {
        try {
            const response = await fetch('/api/dashboard');
            const data = await response.json();
            
            document.getElementById('total-interns').textContent = data.total;
            document.getElementById('present-now').textContent = data.present_now;
            document.getElementById('timed-out').textContent = data.timed_out;
            document.getElementById('absent').textContent = data.absent;
            
            this.updateRecentActivity(data.recent);
            this.updateLastUpdated();
        } catch (error) {
            console.error('Failed to load dashboard:', error);
            this.showError('Failed to load dashboard data');
        }
    }

    updateRecentActivity(recent) {
        const tbody = document.querySelector('#recent-activity tbody');
        if (!tbody) return;

        if (recent.length === 0) {
            tbody.innerHTML = '<tr class="empty-state"><td colspan="5">No activity yet today</td></tr>';
            return;
        }

        tbody.innerHTML = recent.map(log => `
            <tr>
                <td>${this.formatTime(log.scanned_at)}</td>
                <td><strong>${log.name}</strong></td>
                <td>${log.department}</td>
                <td><span class="status-badge ${log.action.toLowerCase()}">${log.action}</span></td>
                <td><code>${log.intern_id}</code></td>
            </tr>
        `).join('');
    }

    updateLastUpdated() {
        const indicator = document.getElementById('last-updated');
        if (indicator) {
            const now = new Date();
            indicator.textContent = `Updated at ${now.toLocaleTimeString()}`;
        }
    }

    // ================================================================
    // SCAN
    // ================================================================

    async scan() {
        const barcodeInput = document.getElementById('barcode-input');
        const barcode = barcodeInput?.value.trim();

        if (!barcode) {
            this.showScanError('Please enter a barcode');
            return;
        }

        try {
            const response = await fetch('/api/scan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ barcode })
            });

            const data = await response.json();
            barcodeInput.value = '';

            if (response.ok) {
                this.showScanSuccess(data);
                // Refresh dashboard
                if (this.currentView === 'dashboard') {
                    this.loadDashboard();
                }
            } else {
                this.showScanError(data.error === 'not_found' 
                    ? `Intern not found: ${barcode}` 
                    : data.error);
            }
        } catch (error) {
            console.error('Scan failed:', error);
            this.showScanError('Failed to process scan');
        }
    }

    showScanSuccess(data) {
        const resultDiv = document.getElementById('scan-result');
        if (!resultDiv) return;

        resultDiv.className = 'scan-result success';
        resultDiv.innerHTML = `
            <div style="text-align: center; width: 100%;">
                <p style="font-size: 1.5rem; margin-bottom: 0.5rem;">✓ ${data.action}</p>
                <p style="font-size: 1.25rem; font-weight: 600; margin-bottom: 0.25rem;">${data.intern.name}</p>
                <p style="font-size: 0.9rem; margin-bottom: 1rem;">Time: ${data.time}</p>
                <p style="font-size: 0.85rem; color: inherit; opacity: 0.8;">
                    Today: ${data.hours_today}h | Total: ${data.total_hours}h
                </p>
            </div>
        `;
    }

    showScanError(message) {
        const resultDiv = document.getElementById('scan-result');
        if (!resultDiv) return;

        resultDiv.className = 'scan-result error';
        resultDiv.innerHTML = `
            <div style="text-align: center; width: 100%;">
                <p style="font-size: 1.5rem; margin-bottom: 0.5rem;">✕ Error</p>
                <p style="font-size: 1rem; margin: 0;">${message}</p>
            </div>
        `;
    }

    // ================================================================
    // INTERNS
    // ================================================================

    async loadInterns() {
        try {
            const response = await fetch('/api/interns');
            this.interns = await response.json();
            this.renderInternsList(this.interns);
            this.populateInternFilter();
        } catch (error) {
            console.error('Failed to load interns:', error);
            this.showError('Failed to load interns');
        }
    }

    renderInternsList(interns) {
        const tbody = document.querySelector('#interns-table tbody');
        if (!tbody) return;

        if (interns.length === 0) {
            tbody.innerHTML = '<tr class="empty-state"><td colspan="7">No interns yet. Click "Add Intern" to get started.</td></tr>';
            return;
        }

        tbody.innerHTML = interns.map(intern => {
            const progress = (intern.total_hours / intern.required_hours) * 100;
            return `
                <tr>
                    <td><strong>${intern.name}</strong></td>
                    <td><code>${intern.id}</code></td>
                    <td>${intern.department}</td>
                    <td>${intern.school || '—'}</td>
                    <td>${intern.total_hours} / ${intern.required_hours}</td>
                    <td>
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${Math.min(progress, 100)}%"></div>
                        </div>
                    </td>
                    <td>
                        <button class="btn-icon" onclick="app.editIntern('${intern.id}')" title="Edit">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn-icon" onclick="app.deleteInternConfirm('${intern.id}')" title="Delete">
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    filterInterns(query) {
        const filtered = this.interns.filter(intern =>
            intern.name.toLowerCase().includes(query.toLowerCase()) ||
            intern.id.toLowerCase().includes(query.toLowerCase()) ||
            intern.department.toLowerCase().includes(query.toLowerCase())
        );
        this.renderInternsList(filtered);
    }

    showInternForm() {
        this.editingInternId = null;
        document.getElementById('form-title').textContent = 'Add New Intern';
        document.getElementById('intern-form').reset();
        document.getElementById('intern-id').disabled = false;
        document.getElementById('intern-form-container').classList.remove('hidden');
        document.getElementById('intern-id').focus();
    }

    hideInternForm() {
        document.getElementById('intern-form-container').classList.add('hidden');
        this.editingInternId = null;
    }

    editIntern(internId) {
        const intern = this.interns.find(i => i.id === internId);
        if (!intern) return;

        this.editingInternId = internId;
        document.getElementById('form-title').textContent = 'Edit Intern';
        document.getElementById('intern-id').value = intern.id;
        document.getElementById('intern-id').disabled = true;
        document.getElementById('intern-name').value = intern.name;
        document.getElementById('intern-department').value = intern.department;
        document.getElementById('intern-school').value = intern.school || '';
        document.getElementById('intern-required-hours').value = intern.required_hours;
        document.getElementById('intern-start-date').value = intern.start_date || '';
        
        document.getElementById('intern-form-container').classList.remove('hidden');
        document.getElementById('intern-name').focus();
    }

    async saveIntern() {
        const formData = {
            id: document.getElementById('intern-id').value.trim(),
            name: document.getElementById('intern-name').value.trim(),
            department: document.getElementById('intern-department').value,
            school: document.getElementById('intern-school').value.trim(),
            required_hours: parseInt(document.getElementById('intern-required-hours').value) || 240,
            start_date: document.getElementById('intern-start-date').value
        };

        if (!formData.id || !formData.name || !formData.department) {
            this.showError('Please fill all required fields');
            return;
        }

        try {
            const method = this.editingInternId ? 'PUT' : 'POST';
            const url = this.editingInternId 
                ? `/api/interns/${this.editingInternId}`
                : '/api/interns';

            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });

            if (response.ok) {
                this.showSuccess(this.editingInternId ? 'Intern updated' : 'Intern added');
                this.hideInternForm();
                this.loadInterns();
            } else {
                const error = await response.json();
                this.showError(error.error || 'Failed to save intern');
            }
        } catch (error) {
            console.error('Save failed:', error);
            this.showError('Failed to save intern');
        }
    }

    deleteInternConfirm(internId) {
        const intern = this.interns.find(i => i.id === internId);
        if (!intern) return;

        this.confirmCallback = () => this.deleteIntern(internId);
        this.showModal(
            'Delete Intern',
            `Are you sure you want to delete ${intern.name}? This cannot be undone.`
        );
    }

    async deleteIntern(internId) {
        try {
            const response = await fetch(`/api/interns/${internId}`, { method: 'DELETE' });
            if (response.ok) {
                this.showSuccess('Intern deleted');
                this.loadInterns();
            } else {
                this.showError('Failed to delete intern');
            }
        } catch (error) {
            console.error('Delete failed:', error);
            this.showError('Failed to delete intern');
        }
    }

    // ================================================================
    // ATTENDANCE
    // ================================================================

    async loadAttendance() {
        try {
            const date = document.getElementById('filter-date')?.value || '';
            const internId = document.getElementById('filter-intern')?.value || '';
            
            const params = new URLSearchParams();
            if (date) params.append('date', date);
            if (internId) params.append('intern_id', internId);

            const response = await fetch(`/api/attendance?${params}`);
            this.attendanceData = await response.json();
            this.renderAttendanceTable(this.attendanceData);
        } catch (error) {
            console.error('Failed to load attendance:', error);
            this.showError('Failed to load attendance');
        }
    }

    renderAttendanceTable(records) {
        const tbody = document.querySelector('#attendance-table tbody');
        if (!tbody) return;

        if (records.length === 0) {
            tbody.innerHTML = '<tr class="empty-state"><td colspan="7">No attendance records found</td></tr>';
            return;
        }

        tbody.innerHTML = records.map(record => `
            <tr>
                <td>${record.date}</td>
                <td>${this.formatTime(record.scanned_at)}</td>
                <td><strong>${record.name}</strong></td>
                <td><code>${record.intern_id}</code></td>
                <td>${record.department}</td>
                <td><span class="status-badge ${record.action.toLowerCase()}">${record.action}</span></td>
                <td>
                    <button class="btn-icon" onclick="app.deleteLogConfirm(${record.log_id})" title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `).join('');
    }

    deleteLogConfirm(logId) {
        this.confirmCallback = () => this.deleteLog(logId);
        this.showModal('Delete Record', 'Are you sure you want to delete this attendance record?');
    }

    async deleteLog(logId) {
        try {
            const response = await fetch(`/api/attendance/${logId}`, { method: 'DELETE' });
            if (response.ok) {
                this.showSuccess('Record deleted');
                this.loadAttendance();
            } else {
                this.showError('Failed to delete record');
            }
        } catch (error) {
            console.error('Delete failed:', error);
            this.showError('Failed to delete record');
        }
    }

    // ================================================================
    // EXPORT
    // ================================================================

    async exportCSV() {
        try {
            const response = await fetch('/api/export/csv');
            if (!response.ok) throw new Error('Export failed');

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `attendance-${new Date().toISOString().split('T')[0]}.csv`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            this.showSuccess('CSV exported successfully');
        } catch (error) {
            console.error('Export failed:', error);
            this.showError('Failed to export CSV');
        }
    }

    // ================================================================
    // MODALS & NOTIFICATIONS
    // ================================================================

    showModal(title, message) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-message').textContent = message;
        document.getElementById('modal-overlay').classList.remove('hidden');
        document.getElementById('confirm-modal').classList.remove('hidden');
    }

    hideModal() {
        document.getElementById('modal-overlay').classList.add('hidden');
        document.getElementById('confirm-modal').classList.add('hidden');
        this.confirmCallback = null;
    }

    showSuccess(message) {
        this.showNotification(message, 'success');
    }

    showError(message) {
        this.showNotification(message, 'error');
    }

    showNotification(message, type) {
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 1rem 1.5rem;
            background: ${type === 'success' ? '#27AE60' : '#E74C3C'};
            color: white;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
            z-index: 3000;
            animation: slideInRight 300ms ease-out;
            max-width: 400px;
        `;

        document.body.appendChild(notification);
        setTimeout(() => {
            notification.style.animation = 'slideOutRight 300ms ease-in forwards';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }

    // ================================================================
    // UTILITIES
    // ================================================================

    formatTime(isoString) {
        const date = new Date(isoString);
        return date.toLocaleTimeString('en-US', { 
            hour: '2-digit', 
            minute: '2-digit', 
            hour12: true 
        });
    }

    populateInternFilter() {
        const select = document.getElementById('filter-intern');
        if (!select) return;

        const currentValue = select.value;
        select.innerHTML = '<option value="">All Interns</option>' + 
            this.interns.map(i => `<option value="${i.id}">${i.name}</option>`).join('');
        select.value = currentValue;
    }
}

// ================================================================
// APPLICATION STARTUP
// ================================================================

const app = new InternTrackApp();

// Add CSS for animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from {
            opacity: 0;
            transform: translateX(100px);
        }
        to {
            opacity: 1;
            transform: translateX(0);
        }
    }

    @keyframes slideOutRight {
        from {
            opacity: 1;
            transform: translateX(0);
        }
        to {
            opacity: 0;
            transform: translateX(100px);
        }
    }
`;
document.head.appendChild(style);
