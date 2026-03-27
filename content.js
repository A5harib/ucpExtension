// Function to initialize the UI
function injectUI() {
    const container = document.createElement('div');
    container.id = 'ucp-custom-submissions-container';
    
    const header = document.createElement('h2');
    header.innerHTML = 'Pending Submissions <span id="ucp-submission-count" class="ucp-badge" style="display:none;">0</span>';
    
    const content = document.createElement('div');
    content.id = 'ucp-custom-submissions-content';
    content.innerHTML = '<div class="ucp-loading">Scanning your courses for assignments...</div>';
    
    container.appendChild(header);
    container.appendChild(content);
    
    // Attempt to insert right before the Classes, Grades and Attendance section
    // or just after the first card
    const targetEl = document.querySelector('.md-card') || document.querySelector('#page_content_inner') || document.body;
    
    if (targetEl.parentNode) {
        targetEl.parentNode.insertBefore(container, targetEl);
    } else {
        document.body.prepend(container);
    }
}

// Extract course IDs from dashboard links
function getCourseLinks() {
    // Look for any links that might point to a course page
    const links = document.querySelectorAll('a[href*="/student/course/"], a[href*="/student/class/"]');
    const courseMap = {}; // Use map to deduplicate by id
    
    links.forEach(link => {
        const href = link.getAttribute('href');
        const match = href.match(/\/student\/(?:course|class)\/(?:info|dashboard|submission)\/([a-zA-Z0-9_\-]+)/);
        if (match && match[1]) {
             let title = link.innerText.trim();
             // Often the block/card has the title
             if (!title || title.length < 3) {
                 // Traverse up to find a card header
                 const card = link.closest('.md-card');
                 if (card) {
                     const headerEl = card.querySelector('h3') || card.querySelector('.md-card-toolbar-heading-text') || card.querySelector('div[style*="background"]');
                     if (headerEl) title = headerEl.innerText.trim();
                 }
                 if (!title) title = 'Course ' + match[1].substring(0, 4);
             }
             courseMap[match[1]] = { id: match[1], url: href, title: title };
        }
    });
    
    return Object.values(courseMap);
}

// Fetch submissions for a course
async function fetchSubmissions(course) {
    const submissionsUrl = `/student/course/submission/${course.id}`;
    try {
        const response = await fetch(submissionsUrl);
        const html = await response.text();
        
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');
        
        const rows = doc.querySelectorAll('.table_tree tbody tr.table-child-row[submission_id]');
        const submissions = [];
        
        rows.forEach(row => {
            const titleEl = row.querySelector('.rec_submission_title');
            const descEl = row.querySelector('.rec_submission_description');
            const dateEl = row.querySelector('.rec_submission_date');
            const dueDateEl = row.querySelector('.rec_submission_due_date');
            const downloadLink = row.querySelector('#downlaod_file, a[title="Download"]');
            const uploadBtn = row.querySelector('.upload_submission');
            
            submissions.push({
                courseId: course.id,
                courseTitle: course.title,
                submissionId: row.getAttribute('submission_id'),
                title: titleEl ? titleEl.innerText.trim() : 'Unknown Assignment',
                desc: descEl ? descEl.innerText.trim() : '',
                date: dateEl ? dateEl.innerText.trim() : '',
                dueDate: dueDateEl ? dueDateEl.innerText.trim() : '',
                downloadUrl: downloadLink ? downloadLink.getAttribute('href') : null,
                canUpload: !!uploadBtn
            });
        });
        
        return submissions;
    } catch (e) {
        console.error(`Error fetching submissions for ${course.title} (${course.id})`, e);
        return [];
    }
}

// Main execution
async function run() {
    injectUI();
    const courses = getCourseLinks();
    const content = document.getElementById('ucp-custom-submissions-content');
    
    if (courses.length === 0) {
        content.innerHTML = '<div class="ucp-no-submissions" style="color:#d32f2f; background-color: #fee;">Could not find any course links on the dashboard. Is the page fully loaded?</div>';
        return;
    }

    let allSubmissions = [];
    
    for (const course of courses) {
        const subs = await fetchSubmissions(course);
        allSubmissions = allSubmissions.concat(subs);
    }
    
    renderResults(allSubmissions);
}

function renderResults(submissions) {
    const content = document.getElementById('ucp-custom-submissions-content');
    const badge = document.getElementById('ucp-submission-count');
    
    // Optionally filter only active ones or show all
    // Let's show all, but highlight those that need uploading
    
    if (submissions.length === 0) {
        content.innerHTML = '<div class="ucp-no-submissions">🎉 No pending submissions found! You are all caught up.</div>';
        return;
    }
    
    // Sort by due date (closest first)
    submissions.sort((a, b) => {
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(a.dueDate) - new Date(b.dueDate);
    });
    
    const pendingCount = submissions.filter(s => s.canUpload).length;
    if (pendingCount > 0) {
        badge.innerText = pendingCount;
        badge.style.display = 'inline-block';
    }
    
    let html = `<table class="ucp-submissions-table">
        <thead>
            <tr>
                <th>Course</th>
                <th>Assignment</th>
                <th>Due Date</th>
                <th>Action</th>
            </tr>
        </thead>
        <tbody>
    `;
    
    submissions.forEach(sub => {
        const link = `<a href="/student/course/info/${sub.courseId}" class="ucp-sub-course-link">${sub.courseTitle}</a>`;
        
        let actionHtml = '';
        if (sub.canUpload) {
            actionHtml = `<a href="/student/course/submission/${sub.courseId}" class="ucp-status-upload">Upload Required</a>`;
        } else {
             actionHtml = `<span style="color: grey;">View Submission</span>`;
        }
        
        html += `
            <tr style="background-color: ${sub.canUpload ? '#fffcf0' : 'transparent'}">
                <td>${link}</td>
                <td>
                    <strong>${sub.title}</strong>
                </td>
                <td>${sub.dueDate || 'N/A'}</td>
                <td>${actionHtml}</td>
            </tr>
        `;
    });
    
    html += `</tbody></table>`;
    content.innerHTML = html;
}

// Start sequence: Adding a slight delay in case dynamic content is loading
setTimeout(() => {
    run();
}, 2500);
