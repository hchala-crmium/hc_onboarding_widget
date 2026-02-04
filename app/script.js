let moduleName, recordID;

// === Cache Configuration ===
const CACHE_DURATION = 5 * 60 * 1000;

const cache = {
  record: { data: null, timestamp: null },
  deals: { data: null, timestamp: null },
  tasks: { data: null, timestamp: null },
  meetings: { data: null, timestamp: null },
  relatedLists: { data: null, timestamp: null }
};

// === Cache Helper Functions ===
function isCacheValid(cacheKey) {
  const cached = cache[cacheKey];
  if (!cached.data || !cached.timestamp) return false;
  
  const now = Date.now();
  return (now - cached.timestamp) < CACHE_DURATION;
}

function setCache(cacheKey, data) {
  cache[cacheKey] = {
    data: data,
    timestamp: Date.now()
  };
}

function getCache(cacheKey) {
  return cache[cacheKey].data;
}

function clearCache(cacheKey = null) {
  if (cacheKey) {
    cache[cacheKey] = { data: null, timestamp: null };
  } else {
    Object.keys(cache).forEach(key => {
      cache[key] = { data: null, timestamp: null };
    });
  }
}

// === Page Load ===
ZOHO.embeddedApp.on("PageLoad", async function (data) {
  console.log("Data:", data);

  moduleName = data.Entity;
  recordID = data.EntityId;

  fetchRecord(moduleName, recordID);
  fetchRelatedDeals(moduleName, recordID);

  await fetchRelatedTasks(moduleName, recordID);
  await fetchRelatedMeetings(moduleName, recordID);
  await fetchRelatedLists(moduleName);

  getRecentActivities();
});

ZOHO.embeddedApp.init();

// === Fetch Related Lists with Cache ===
function fetchRelatedLists(moduleName) {
  if (isCacheValid('relatedLists')) {
    console.log("Using cached related lists");
    return;
  }

  ZOHO.CRM.META.getRelatedList({ Entity: moduleName }).then(function (data) {
    console.log("Related lists:", data);
    setCache('relatedLists', data);
  });
}

// === Fetch Record with Cache ===
function fetchRecord(moduleName, recordId) {
  if (isCacheValid('record')) {
    console.log("Using cached record data");
    displayRecord(getCache('record'));
    return;
  }

  document.getElementById("loading").style.display = "block";
  document.getElementById("content").style.display = "none";
  document.getElementById("error").style.display = "none";

  ZOHO.CRM.API.getRecord({ Entity: moduleName, RecordID: recordId })
    .then((response) => {
      console.log("Record Data:", response);

      if (response && response.data && response.data.length > 0) {
        const record = response.data[0];
        setCache('record', record);
        displayRecord(record);
      } else {
        showError("No data found");
      }
    })
    .catch((error) => {
      console.error("API Error:", error);
      showError("Error fetching record");
    });
}

function displayRecord(record) {
  document.getElementById("record-title").innerText = record.Full_Name || "No Name";
  document.getElementById("email").innerText = record.Email || "-";
  document.getElementById("phone").innerText = record.Phone || "-";
  document.getElementById("company").innerText = record.Company || "-";

  document.getElementById("loading").style.display = "none";
  document.getElementById("content").style.display = "block";
}

// === Fetch Related Records ===
async function fetchRelatedRecords(entity, recordID, relatedModule) {
  try {
    const res = await ZOHO.CRM.API.getRelatedRecords({
      Entity: entity,
      RecordID: recordID,
      RelatedList: relatedModule,
    });

    return res.data || [];
  } catch (err) {
    console.error("API Error:", err);
    showError("Error fetching record");
    return [];
  }
}

// === Open Record ===
function openRecord(entity, recordId) {
  ZOHO.CRM.UI.Record.open({
    Entity: entity,
    RecordID: recordId,
    Target: "_blank",
  })
    .then(function (data) {
      console.log("Open record result:", data);
    })
    .catch(function (err) {
      console.error("Error opening record:", err);
    });
}

// === Deals Section ===
let allDeals = [];

async function fetchRelatedDeals(entity, recordID) {
  if (isCacheValid('deals')) {
    console.log("Using cached deals data");
    allDeals = getCache('deals');
    renderDeals(allDeals);
    return;
  }

  const deals = await fetchRelatedRecords(entity, recordID, "Deals");
  allDeals = deals;
  setCache('deals', deals);
  renderDeals(deals);
}

function renderDeals(deals) {
  const table = document.getElementById("deals-table");
  const tbody = table.querySelector("tbody");
  const tfoot = table.querySelector("tfoot");

  tbody.innerHTML = "";
  if (tfoot) tfoot.innerHTML = "";

  if (!deals || deals.length === 0) {
    table.style.display = "none";
    document.getElementById("no-deals").style.display = "block";
    return;
  }

  table.style.display = "table";
  document.getElementById("no-deals").style.display = "none";

  let totalAmount = 0;

  for (const deal of deals) {
    console.log("Deal data:", deal);

    const deal_name = deal.Deal_Name || "No name";
    const amount = deal.Amount || 0;
    const stage = deal.Stage || "-";
    const closing_date_raw = deal.Closing_Date;

    const currencySymbol = deal.$currency_symbol || "₴";
    const formattedAmount =
      amount.toLocaleString("uk-UA", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }) +
      " " +
      currencySymbol;

    const formattedDate = closing_date_raw
      ? new Date(closing_date_raw).toLocaleDateString("uk-UA", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
      : "-";

    totalAmount += amount;

    const row = document.createElement("tr");

    const deal_name_td = document.createElement("td");
    const dealLink = document.createElement("a");
    dealLink.href = "#";
    dealLink.textContent = deal_name;
    dealLink.addEventListener("click", () => openRecord("Deals", deal.id));
    deal_name_td.appendChild(dealLink);

    const amount_td = document.createElement("td");
    amount_td.textContent = formattedAmount;

    const stage_td = document.createElement("td");
    stage_td.textContent = stage;

    const closing_date_td = document.createElement("td");
    closing_date_td.textContent = formattedDate;

    row.appendChild(deal_name_td);
    row.appendChild(amount_td);
    row.appendChild(stage_td);
    row.appendChild(closing_date_td);

    tbody.appendChild(row);
  }

  if (tfoot) {
    const totalRow = document.createElement("tr");
    const totalCell = document.createElement("td");
    totalCell.colSpan = 4;
    totalCell.style.textAlign = "right";
    totalCell.textContent =
      "Total Deals Value: " +
      totalAmount.toLocaleString("uk-UA", { minimumFractionDigits: 2 }) +
      " ₴";
    totalRow.appendChild(totalCell);
    tfoot.appendChild(totalRow);
  }
}

// === Apply Filters ===
document.getElementById("apply-filters").addEventListener("click", () => {
  const stageFilter = document.getElementById("stage-filter").value;
  const dateFrom = document.getElementById("date-from").value
    ? new Date(document.getElementById("date-from").value)
    : null;
  const dateTo = document.getElementById("date-to").value
    ? new Date(document.getElementById("date-to").value)
    : null;

  let filteredDeals = allDeals.filter((deal) => {
    let stageMatch = !stageFilter || deal.Stage === stageFilter;

    let dateMatch = true;
    if (deal.Closing_Date) {
      const closingDate = new Date(deal.Closing_Date);
      if (dateFrom && closingDate < dateFrom) dateMatch = false;
      if (dateTo && closingDate > dateTo) dateMatch = false;
    }

    return stageMatch && dateMatch;
  });

  renderDeals(filteredDeals);

  localStorage.setItem("stageFilter", stageFilter);
  localStorage.setItem("dateFrom", document.getElementById("date-from").value);
  localStorage.setItem("dateTo", document.getElementById("date-to").value);
});

// === Restore Filters on Load ===
window.addEventListener("load", () => {
  const stageFilter = localStorage.getItem("stageFilter");
  const dateFrom = localStorage.getItem("dateFrom");
  const dateTo = localStorage.getItem("dateTo");

  if (stageFilter) document.getElementById("stage-filter").value = stageFilter;
  if (dateFrom) document.getElementById("date-from").value = dateFrom;
  if (dateTo) document.getElementById("date-to").value = dateTo;
});

// === Activities Section ===
const activities = [];

async function fetchRelatedTasks(entity, recordID) {
  if (isCacheValid('tasks')) {
    console.log("Using cached tasks data");
    const cachedTasks = getCache('tasks');
    cachedTasks.forEach(task => activities.push(task));
    return;
  }

  const tasks = await fetchRelatedRecords(entity, recordID, "Tasks");
  const taskActivities = [];

  if (tasks && tasks.length > 0) {
    for (const task of tasks) {
      const oneTask = {
        type: "Task",
        subject: task.Subject || "No subject",
        status: task.Status || "-",
        date: task.Due_Date ? new Date(task.Due_Date) : null,
        id: task.id,
      };
      activities.push(oneTask);
      taskActivities.push(oneTask);
    }
  }
  
  setCache('tasks', taskActivities);
}

async function fetchRelatedMeetings(entity, recordID) {
  if (isCacheValid('meetings')) {
    console.log("Using cached meetings data");
    const cachedMeetings = getCache('meetings');
    cachedMeetings.forEach(meeting => activities.push(meeting));
    return;
  }

  const meetings = await fetchRelatedRecords(
    entity,
    recordID,
    "Invited_Events",
  );
  console.log("Meetings data:", meetings);
  const meetingActivities = [];

  if (meetings && meetings.length > 0) {
    for (const meeting of meetings) {
      const oneMeeting = {
        type: "Meeting",
        subject: meeting.Event_Title || "No title",
        status: meeting.Event_Status || "-",
        date: meeting.Start_DateTime ? new Date(meeting.Start_DateTime) : null,
        id: meeting.id,
      };
      activities.push(oneMeeting);
      meetingActivities.push(oneMeeting);
    }
  }
  
  setCache('meetings', meetingActivities);
}

function getRecentActivities() {
  const recentActivities = activities
    .filter((act) => act.date !== null)
    .sort((a, b) => a.date - b.date)
    .slice(0, 5);

  const list = document.getElementById("activities-list");
  list.innerHTML = "";

  if (recentActivities.length === 0) {
    const no_activ_mes = document.getElementById("no-activities");
    no_activ_mes.style.display = "block";
    return;
  }

  for (const act of recentActivities) {
    const li = document.createElement("li");
    const formattedDate = act.date.toLocaleString("uk-UA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    const link = document.createElement("a");
    link.href = "#";
    link.textContent = act.subject;

    if (act.type === "Task") {
      link.addEventListener("click", () => openRecord("Tasks", act.id));
    } else if (act.type === "Meeting") {
      link.addEventListener("click", () => openRecord("Events", act.id));
    }

    li.textContent = `${act.type}: `;
    li.appendChild(link);
    li.appendChild(
      document.createTextNode(` (${formattedDate})`),
    );
    list.appendChild(li);
  }
}

// === Error Handling ===
function showError(message) {
  document.getElementById("loading").style.display = "none";
  document.getElementById("content").style.display = "none";
  document.getElementById("error").innerText = message;
  document.getElementById("error").style.display = "block";
}

// === Refresh Data ===
document.getElementById("refresh-btn").addEventListener("click", async () => {
  document.getElementById("loading").style.display = "block";
  document.getElementById("content").style.display = "none";
  document.getElementById("error").style.display = "none";

  try {
    clearCache();
    activities.length = 0;

    fetchRecord(moduleName, recordID);
    await fetchRelatedDeals(moduleName, recordID);
    await fetchRelatedTasks(moduleName, recordID);
    await fetchRelatedMeetings(moduleName, recordID);

    getRecentActivities();

    alert("Data refreshed successfully!");
  } catch (err) {
    console.error("Refresh error:", err);
    showError("Error refreshing data");
  } finally {
    document.getElementById("loading").style.display = "none";
  }
});

// === Create Task ===
document
  .getElementById("create-task-btn")
  .addEventListener("click", async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const dueDate = tomorrow.toISOString().split("T")[0];

    try {
      const taskData = {
        Entity: "Tasks",
        APIData: {
          Subject: "Follow-up with contact",
          Due_Date: dueDate,
          Who_Id: recordID,
        },
      };

      const response = await ZOHO.CRM.API.insertRecord(taskData);
      console.log("Task created:", response);

      if (response && response.data && response.data[0].code === "SUCCESS") {
        alert("Task created successfully!");
        
        clearCache('tasks');
        clearCache('meetings');
        
        activities.length = 0;
        await fetchRelatedTasks(moduleName, recordID);
        await fetchRelatedMeetings(moduleName, recordID);
        getRecentActivities();
      } else {
        showError("Error creating task");
      }
    } catch (err) {
      console.error("Create task error:", err);
      showError("Error creating task");
    }
  });

// === Send Email ===
document.getElementById("send-email-btn").addEventListener("click", () => {
  const email = document.getElementById("email").innerText;

  if (!email || email === "-") {
    showError("No email found for this contact");
    return;
  }

  const subject = "Hello from CRM Widget";
  const body = "This is a test email sent via widget.";

  const mailtoLink = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  window.location.href = mailtoLink;
});

// === Search Records ===
document.getElementById("search-btn").addEventListener("click", async () => {
  const query = document.getElementById("search-input").value.trim();
  const resultsList = document.getElementById("search-results");
  const noResultsMsg = document.getElementById("no-search-results");

  resultsList.innerHTML = "";
  noResultsMsg.style.display = "none";

  if (!query) {
    showError("Please enter a search term");
    return;
  }

  try {
    const response = await ZOHO.CRM.API.searchRecord({
      Entity: moduleName,
      Type: "word",
      Query: query,
    });

    console.log("Search response:", response);

    if (response && response.data && response.data.length > 0) {
      response.data.forEach((record) => {
        const li = document.createElement("li");
        li.textContent = record.Full_Name || record.Name || "Unnamed record";
        resultsList.appendChild(li);
      });
    } else {
      noResultsMsg.style.display = "block";
    }
  } catch (err) {
    console.error("Search error:", err);
    showError("Error performing search");
  }
});