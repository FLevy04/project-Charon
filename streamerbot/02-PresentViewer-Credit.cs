// PresentViewer — credit points for each present viewer (replaces SetYouTubeUserVarById).
using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Text;
using Newtonsoft.Json;

public class CPHInline
{
    private static readonly HttpClient Client = new HttpClient();

    public bool Execute()
    {
        string apiKey = CPH.GetGlobalVar<string>("CharonApiKey") ?? "";
        string bankBase = (CPH.GetGlobalVar<string>("CharonBankUrl") ?? "").Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(apiKey) || string.IsNullOrEmpty(bankBase))
        {
            CPH.LogInfo("[Charon|PresentViewer] ERROR: Global variable 'CharonApiKey' or 'CharonBankUrl' is empty.");
            return false;
        }
        Client.DefaultRequestHeaders.Remove("X-API-Key");
        Client.DefaultRequestHeaders.Add("X-API-Key", apiKey);

        string isLive;
        CPH.TryGetArg("isLive", out isLive);
        if (isLive == null)
        {
            CPH.ShowToastNotification(" ", "Present Viewers - Arg Missing", "isLive is missing.", "");
            return false;
        }
        if (isLive != "True") return true;

        if (!args.ContainsKey("users")) return false;
        var users = (List<Dictionary<string, object>>)args["users"];

        int pointsPerMinute = 10;
        if (args.ContainsKey("pointsPerMinute"))
            int.TryParse(args["pointsPerMinute"].ToString(), out pointsPerMinute);

        var processedUsers = new HashSet<string>();

        foreach (var user in users)
        {
            string currentUser, currentId;
            try
            {
                currentUser = (user["userName"] ?? "").ToString();
                currentId = (user["id"] ?? "").ToString();
            }
            catch { continue; }

            if (string.IsNullOrEmpty(currentUser) || string.IsNullOrEmpty(currentId)) continue;
            if (!processedUsers.Add(currentId)) continue;

            try
            {
                var payload = new { username = currentUser, amount = pointsPerMinute, reason = "presentviewer" };
                string json = JsonConvert.SerializeObject(payload);
                var content = new StringContent(json, Encoding.UTF8, "application/json");
                HttpResponseMessage resp = Client.PostAsync(bankBase + "/api/credit", content)
                                                .GetAwaiter().GetResult();
                if ((int)resp.StatusCode != 200)
                    CPH.LogInfo($"[Charon|PresentViewer] Failed for {currentUser}: {(int)resp.StatusCode}");
            }
            catch (Exception ex)
            {
                CPH.LogInfo($"[Charon|PresentViewer] ERROR for {currentUser}: {ex.Message}");
            }
        }
        return true;
    }
}
