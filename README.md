# 小鸭子闯关

给孩子的网页互动课：学生给机器小鸭子定规则（奖励函数），看它学会走路，再找出它的新问题，一关一关改好。

鸭子的动作由真实训练出来的模型控制，物理模拟也直接在浏览器里运行，不需要服务器。

## 怎么打开

请用电脑，浏览器推荐 Chrome。第一次打开需要联网。

1. 安装 [Node.js](https://nodejs.org/)，版本 22.12 或更新。
2. 下载代码：点本页绿色的 **Code** 按钮，选 **Download ZIP**，然后解压。
3. 在解压后的文件夹里打开终端，依次运行：

   ```bash
   npm install
   ```

   ```bash
   npm run dev
   ```

4. 用浏览器打开 **http://localhost:5173/?stage=walk** ，就是走路这一课。

看的时候不要关终端；看完在终端按 `Ctrl + C` 停止。

## 怎么玩

1. 用方向键操控小鸭子，看看它哪里不对劲。
2. 把看到的问题点出来。
3. 给每个问题选一条规则，开始训练。
4. 看规则解决了什么，再找找又冒出了什么新问题。

一共 3 关。选错规则也没关系，会看到小鸭子学歪的样子。

## 其他页面

| 地址 | 内容 |
|---|---|
| `http://localhost:5173/` | 课程地图 |
| `http://localhost:5173/?stage=walk` | 走路课 |
| `http://localhost:5173/?observe=1` | 查看所有训练好的鸭子（内部用） |
| `http://localhost:5173/?sandbox=1` | 官方原版模拟器 |

## 目前的状态

这是演示版：部分图片是临时图，手机竖屏还没有完整测试。

## 来源和许可

- 基于 Pollen Robotics 的 [Microduck](https://github.com/pollen-robotics/microduck_rl) 和它的网页模拟器修改，代码许可证见 [LICENSE](LICENSE)（Apache 2.0）。
- 鸭子的 3D 模型版权归 Pollen Robotics，**不能商用**，见 [LICENSE-MODELS.md](LICENSE-MODELS.md)（CC BY-NC-SA 4.0）。
